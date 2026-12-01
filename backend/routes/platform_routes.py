"""
Buyer-Seller Real Estate Platform API routes (mounted under /api).
Includes Authentication, Properties CRUD + Image Upload, Browse/Filter/Sort/Pagination,
Inquiries, Wishlist/Favorites, Seller Dashboard, Stats, and Admin Moderation.
"""

import os
import math
import uuid
import logging
from typing import Optional, List, Dict, Any
from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    Query,
    UploadFile,
    status,
)

from db import (
    get_connection,
    now_iso,
    row_to_property_dict,
    get_user_favorite_ids,
)
from auth import (
    hash_password,
    verify_password,
    create_access_token,
    get_optional_user,
    get_current_user,
    require_seller,
    require_admin,
)
from schemas import (
    RegisterRequest,
    LoginRequest,
    UserResponse,
    AuthResponse,
    PropertyResponse,
    PaginatedPropertiesResponse,
    InquiryCreateRequest,
    InquiryResponse,
    StatusUpdateRequest,
    LandingStatsResponse,
    SellerDashboardResponse,
)
from utils import sanitize_location
from . import routes as core_routes

logger = logging.getLogger(__name__)

platform_router = APIRouter(prefix="/api", tags=["Platform"])

# Upload configuration
BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
UPLOAD_DIR = os.path.join(BACKEND_DIR, "static", "uploads")
ALLOWED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
MAX_IMAGE_BYTES = 5 * 1024 * 1024  # 5 MB


def _save_uploaded_image(image: UploadFile) -> str:
    """Validate and save uploaded property image, returning URL path '/static/uploads/...'."""
    os.makedirs(UPLOAD_DIR, exist_ok=True)

    filename = image.filename or ""
    _, ext = os.path.splitext(filename.lower())
    if ext not in ALLOWED_IMAGE_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid image format. Allowed formats: JPG, JPEG, PNG, WEBP.",
        )

    content = image.file.read(MAX_IMAGE_BYTES + 1)
    if len(content) > MAX_IMAGE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Image size exceeds maximum limit of 5 MB.",
        )
    if len(content) == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded image file is empty.",
        )

    safe_name = f"{uuid.uuid4().hex}{ext}"
    dest_path = os.path.join(UPLOAD_DIR, safe_name)
    with open(dest_path, "wb") as f:
        f.write(content)

    return f"/static/uploads/{safe_name}"


def _delete_local_image(image_path: str) -> None:
    """Delete local uploaded image file safely if it lives inside static/uploads."""
    if not image_path or not image_path.startswith("/static/uploads/"):
        return
    filename = os.path.basename(image_path)
    target = os.path.join(UPLOAD_DIR, filename)
    if os.path.exists(target):
        try:
            os.remove(target)
        except OSError:
            pass


def _compute_ml_price(
    area_sqft: float,
    bhk: int,
    bathrooms: float,
    city: str,
    locality: str,
    property_type: str,
    furnishing: str,
) -> float:
    """Call active ModelServer to compute AI predicted price in INR."""
    ms = core_routes.model_server
    if ms is None or not ms.is_loaded:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="ML model unavailable to compute suggested price.",
        )
    try:
        pred, _, _ = ms.predict(
            {
                "area_sqft": float(area_sqft),
                "bhk": int(bhk),
                "bathrooms": float(bathrooms),
                "city": city.strip(),
                "locality": sanitize_location(locality),
                "property_type": property_type.strip(),
                "furnishing": furnishing.strip(),
            }
        )
        return round(float(pred), 2)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))


def _validate_property_inputs(
    area_sqft: float,
    bedrooms: int,
    bathrooms: float,
    asking_price: float,
    title: str,
    description: str,
    city: str,
    locality: str,
) -> None:
    """Validate form inputs for property creation/update."""
    if not title.strip() or len(title.strip()) < 3:
        raise HTTPException(status_code=400, detail="Title must be at least 3 characters.")
    if not description.strip() or len(description.strip()) < 5:
        raise HTTPException(status_code=400, detail="Description must be at least 5 characters.")
    if not city.strip() or not locality.strip():
        raise HTTPException(status_code=400, detail="City and locality are required.")
    if area_sqft < 200 or area_sqft > 20000:
        raise HTTPException(status_code=400, detail="Area must be between 200 and 20,000 sq ft.")
    if bedrooms < 1 or bedrooms > 10:
        raise HTTPException(status_code=400, detail="Bedrooms (BHK) must be between 1 and 10.")
    if bathrooms < 1 or bathrooms > 10:
        raise HTTPException(status_code=400, detail="Bathrooms must be between 1 and 10.")
    if asking_price <= 0:
        raise HTTPException(status_code=400, detail="Asking price must be greater than 0.")


# =====================================================================
# Authentication Endpoints
# =====================================================================

@platform_router.post(
    "/auth/register",
    response_model=AuthResponse,
    status_code=status.HTTP_201_CREATED,
)
async def register(payload: RegisterRequest):
    """Register a new buyer or seller account with PBKDF2-hashed password."""
    with get_connection() as conn:
        existing = conn.execute(
            "SELECT id FROM users WHERE email = ?", (payload.email,)
        ).fetchone()
        if existing:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="An account with this email already exists.",
            )

        pw_hash = hash_password(payload.password)
        created_at = now_iso()
        cursor = conn.execute(
            """
            INSERT INTO users (name, email, password_hash, role, phone, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (payload.name, payload.email, pw_hash, payload.role, payload.phone, created_at),
        )
        user_id = cursor.lastrowid
        row = conn.execute(
            "SELECT id, name, email, role, phone, created_at FROM users WHERE id = ?",
            (user_id,),
        ).fetchone()
        user_dict = dict(row)

    token = create_access_token(user_dict["id"], user_dict["email"], user_dict["role"])
    return AuthResponse(access_token=token, user=UserResponse(**user_dict))


@platform_router.post("/auth/login", response_model=AuthResponse)
async def login(payload: LoginRequest):
    """Authenticate user by email + password and issue signed bearer token."""
    with get_connection() as conn:
        row = conn.execute(
            "SELECT * FROM users WHERE email = ?", (payload.email,)
        ).fetchone()

    if not row or not verify_password(payload.password, row["password_hash"]):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    user_dict = {
        "id": row["id"],
        "name": row["name"],
        "email": row["email"],
        "role": row["role"],
        "phone": row["phone"] or "",
        "created_at": row["created_at"],
    }
    token = create_access_token(user_dict["id"], user_dict["email"], user_dict["role"])
    return AuthResponse(access_token=token, user=UserResponse(**user_dict))


@platform_router.get("/auth/me", response_model=UserResponse)
async def get_me(user: Dict[str, Any] = Depends(get_current_user)):
    """Return currently authenticated user profile."""
    return UserResponse(**user)


# =====================================================================
# Landing Page Stats & Featured Listings
# =====================================================================

@platform_router.get("/stats", response_model=LandingStatsResponse)
async def get_landing_stats(
    current_user: Optional[Dict[str, Any]] = Depends(get_optional_user),
):
    """Return live SQLite counts + latest 6 available properties for landing page."""
    with get_connection() as conn:
        total_props = conn.execute("SELECT COUNT(*) AS c FROM properties").fetchone()["c"]
        avail_props = conn.execute(
            "SELECT COUNT(*) AS c FROM properties WHERE status = 'available'"
        ).fetchone()["c"]
        pred_count = conn.execute(
            "SELECT COUNT(*) AS c FROM prediction_logs"
        ).fetchone()["c"]
        inq_count = conn.execute("SELECT COUNT(*) AS c FROM inquiries").fetchone()["c"]

        fav_ids = get_user_favorite_ids(
            conn, current_user["id"] if current_user else None
        )
        rows = conn.execute(
            """
            SELECT p.*, u.name AS seller_name, u.phone AS seller_phone, u.email AS seller_email
            FROM properties p
            JOIN users u ON p.seller_id = u.id
            WHERE p.status = 'available'
            ORDER BY p.created_at DESC, p.id DESC
            LIMIT 6
            """
        ).fetchall()

        featured = [row_to_property_dict(r, fav_ids) for r in rows]

    cities_covered = 7
    if core_routes.model_server and core_routes.model_server.cities:
        cities_covered = len(core_routes.model_server.cities)

    return LandingStatsResponse(
        properties_listed=total_props,
        available_properties=avail_props,
        predictions_made=pred_count,
        inquiries_count=inq_count,
        cities_covered=cities_covered,
        featured_listings=[PropertyResponse(**item) for item in featured],
    )


# =====================================================================
# Buyer Browse & Property Detail Endpoints
# =====================================================================

@platform_router.get("/properties", response_model=PaginatedPropertiesResponse)
async def browse_properties(
    q: Optional[str] = Query(default=None, description="Keyword search"),
    city: Optional[str] = Query(default=None),
    min_price: Optional[float] = Query(default=None, ge=0),
    max_price: Optional[float] = Query(default=None, ge=0),
    bedrooms: Optional[int] = Query(default=None, ge=1, le=10),
    min_bedrooms: Optional[int] = Query(default=None, ge=1, le=10),
    status_filter: str = Query(default="available", alias="status"),
    sort: str = Query(default="newest"),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=9, ge=1, le=50),
    current_user: Optional[Dict[str, Any]] = Depends(get_optional_user),
):
    """Browse, filter, search, sort, and paginate property listings."""
    where_clauses: List[str] = []
    params: List[Any] = []

    if status_filter and status_filter in ("available", "sold"):
        where_clauses.append("p.status = ?")
        params.append(status_filter)

    if city and city.strip():
        where_clauses.append("LOWER(p.city) = LOWER(?)")
        params.append(city.strip())

    if min_price is not None:
        where_clauses.append("p.asking_price >= ?")
        params.append(min_price)

    if max_price is not None:
        where_clauses.append("p.asking_price <= ?")
        params.append(max_price)

    if bedrooms is not None:
        where_clauses.append("p.bedrooms = ?")
        params.append(bedrooms)
    elif min_bedrooms is not None:
        where_clauses.append("p.bedrooms >= ?")
        params.append(min_bedrooms)

    if q and q.strip():
        pattern = f"%{q.strip()}%"
        where_clauses.append(
            "(p.title LIKE ? OR p.description LIKE ? OR p.locality LIKE ? OR p.city LIKE ?)"
        )
        params.extend([pattern, pattern, pattern, pattern])

    where_sql = f"WHERE {' AND '.join(where_clauses)}" if where_clauses else ""

    order_map = {
        "newest": "p.created_at DESC, p.id DESC",
        "price_asc": "p.asking_price ASC, p.id DESC",
        "price_desc": "p.asking_price DESC, p.id DESC",
        "best_deal": "((p.asking_price - p.predicted_price) / CASE WHEN p.predicted_price > 0 THEN p.predicted_price ELSE 1 END) ASC",
    }
    order_sql = order_map.get(sort, order_map["newest"])

    with get_connection() as conn:
        count_row = conn.execute(
            f"SELECT COUNT(*) AS total FROM properties p {where_sql}",
            tuple(params),
        ).fetchone()
        total = count_row["total"]

        total_pages = max(1, math.ceil(total / limit))
        offset = (page - 1) * limit

        fav_ids = get_user_favorite_ids(
            conn, current_user["id"] if current_user else None
        )

        rows = conn.execute(
            f"""
            SELECT p.*, u.name AS seller_name, u.phone AS seller_phone, u.email AS seller_email
            FROM properties p
            JOIN users u ON p.seller_id = u.id
            {where_sql}
            ORDER BY {order_sql}
            LIMIT ? OFFSET ?
            """,
            tuple(params + [limit, offset]),
        ).fetchall()

        items = [PropertyResponse(**row_to_property_dict(r, fav_ids)) for r in rows]

    return PaginatedPropertiesResponse(
        items=items,
        total=total,
        page=page,
        limit=limit,
        total_pages=total_pages,
    )


@platform_router.get("/properties/{property_id}", response_model=PropertyResponse)
async def get_property_detail(
    property_id: int,
    current_user: Optional[Dict[str, Any]] = Depends(get_optional_user),
):
    """Return full details of a single property listing including AI price comparison."""
    with get_connection() as conn:
        row = conn.execute(
            """
            SELECT p.*, u.name AS seller_name, u.phone AS seller_phone, u.email AS seller_email
            FROM properties p
            JOIN users u ON p.seller_id = u.id
            WHERE p.id = ?
            """,
            (property_id,),
        ).fetchone()

        if not row:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Property listing not found.",
            )

        fav_ids = get_user_favorite_ids(
            conn, current_user["id"] if current_user else None
        )
        prop_dict = row_to_property_dict(row, fav_ids)

    return PropertyResponse(**prop_dict)


# =====================================================================
# Seller Listing Management (Protected: Seller or Admin)
# =====================================================================

@platform_router.post(
    "/properties",
    response_model=PropertyResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_property(
    title: str = Form(...),
    description: str = Form(...),
    city: str = Form(...),
    locality: str = Form(...),
    area_sqft: float = Form(...),
    bedrooms: int = Form(...),
    bathrooms: float = Form(...),
    property_type: str = Form("Apartment"),
    furnishing: str = Form("Semi-furnished"),
    asking_price: float = Form(...),
    predicted_price: Optional[float] = Form(None),
    image: Optional[UploadFile] = File(None),
    seller: Dict[str, Any] = Depends(require_seller),
):
    """Create a new property listing with ML-predicted benchmark price and optional image."""
    _validate_property_inputs(
        area_sqft, bedrooms, bathrooms, asking_price, title, description, city, locality
    )

    clean_locality = sanitize_location(locality)
    # Compute predicted price cleanly on backend if omitted or invalid
    if predicted_price is None or predicted_price <= 0:
        computed_pred = _compute_ml_price(
            area_sqft, bedrooms, bathrooms, city, clean_locality, property_type, furnishing
        )
    else:
        computed_pred = round(float(predicted_price), 2)

    image_path = ""
    if image and image.filename:
        image_path = _save_uploaded_image(image)

    created_at = now_iso()
    with get_connection() as conn:
        cursor = conn.execute(
            """
            INSERT INTO properties (
                seller_id, title, description, city, locality,
                area_sqft, bedrooms, bathrooms, property_type, furnishing,
                asking_price, predicted_price, image_path, status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'available', ?)
            """,
            (
                seller["id"],
                title.strip(),
                description.strip(),
                city.strip(),
                clean_locality,
                float(area_sqft),
                int(bedrooms),
                float(bathrooms),
                property_type.strip(),
                furnishing.strip(),
                round(float(asking_price), 2),
                computed_pred,
                image_path,
                created_at,
            ),
        )
        prop_id = cursor.lastrowid
        row = conn.execute(
            """
            SELECT p.*, u.name AS seller_name, u.phone AS seller_phone, u.email AS seller_email
            FROM properties p
            JOIN users u ON p.seller_id = u.id
            WHERE p.id = ?
            """,
            (prop_id,),
        ).fetchone()
        prop_dict = row_to_property_dict(row)

    return PropertyResponse(**prop_dict)


@platform_router.put("/properties/{property_id}", response_model=PropertyResponse)
async def update_property(
    property_id: int,
    title: str = Form(...),
    description: str = Form(...),
    city: str = Form(...),
    locality: str = Form(...),
    area_sqft: float = Form(...),
    bedrooms: int = Form(...),
    bathrooms: float = Form(...),
    property_type: str = Form("Apartment"),
    furnishing: str = Form("Semi-furnished"),
    asking_price: float = Form(...),
    predicted_price: Optional[float] = Form(None),
    image: Optional[UploadFile] = File(None),
    seller: Dict[str, Any] = Depends(require_seller),
):
    """Update an existing property listing (owner seller or admin only)."""
    _validate_property_inputs(
        area_sqft, bedrooms, bathrooms, asking_price, title, description, city, locality
    )

    with get_connection() as conn:
        existing = conn.execute(
            "SELECT * FROM properties WHERE id = ?", (property_id,)
        ).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Property listing not found.")

        if existing["seller_id"] != seller["id"] and seller["role"] != "admin":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You can only edit your own property listings.",
            )

        clean_locality = sanitize_location(locality)
        if predicted_price is None or predicted_price <= 0:
            computed_pred = _compute_ml_price(
                area_sqft, bedrooms, bathrooms, city, clean_locality, property_type, furnishing
            )
        else:
            computed_pred = round(float(predicted_price), 2)

        image_path = existing["image_path"]
        if image and image.filename:
            new_image = _save_uploaded_image(image)
            _delete_local_image(image_path)
            image_path = new_image

        conn.execute(
            """
            UPDATE properties
            SET title = ?, description = ?, city = ?, locality = ?,
                area_sqft = ?, bedrooms = ?, bathrooms = ?, property_type = ?,
                furnishing = ?, asking_price = ?, predicted_price = ?, image_path = ?
            WHERE id = ?
            """,
            (
                title.strip(),
                description.strip(),
                city.strip(),
                clean_locality,
                float(area_sqft),
                int(bedrooms),
                float(bathrooms),
                property_type.strip(),
                furnishing.strip(),
                round(float(asking_price), 2),
                computed_pred,
                image_path,
                property_id,
            ),
        )

        row = conn.execute(
            """
            SELECT p.*, u.name AS seller_name, u.phone AS seller_phone, u.email AS seller_email
            FROM properties p
            JOIN users u ON p.seller_id = u.id
            WHERE p.id = ?
            """,
            (property_id,),
        ).fetchone()
        prop_dict = row_to_property_dict(row)

    return PropertyResponse(**prop_dict)


@platform_router.patch("/properties/{property_id}/status", response_model=PropertyResponse)
async def update_property_status(
    property_id: int,
    payload: StatusUpdateRequest,
    seller: Dict[str, Any] = Depends(require_seller),
):
    """Toggle property listing status between 'available' and 'sold'."""
    with get_connection() as conn:
        existing = conn.execute(
            "SELECT * FROM properties WHERE id = ?", (property_id,)
        ).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Property listing not found.")

        if existing["seller_id"] != seller["id"] and seller["role"] != "admin":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You can only update your own property listings.",
            )

        conn.execute(
            "UPDATE properties SET status = ? WHERE id = ?",
            (payload.status, property_id),
        )
        row = conn.execute(
            """
            SELECT p.*, u.name AS seller_name, u.phone AS seller_phone, u.email AS seller_email
            FROM properties p
            JOIN users u ON p.seller_id = u.id
            WHERE p.id = ?
            """,
            (property_id,),
        ).fetchone()
        prop_dict = row_to_property_dict(row)

    return PropertyResponse(**prop_dict)


@platform_router.delete("/properties/{property_id}", status_code=status.HTTP_200_OK)
async def delete_property(
    property_id: int,
    seller: Dict[str, Any] = Depends(require_seller),
):
    """Delete a property listing (owner seller or admin)."""
    with get_connection() as conn:
        existing = conn.execute(
            "SELECT * FROM properties WHERE id = ?", (property_id,)
        ).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Property listing not found.")

        if existing["seller_id"] != seller["id"] and seller["role"] != "admin":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You can only delete your own property listings.",
            )

        _delete_local_image(existing["image_path"])
        conn.execute("DELETE FROM properties WHERE id = ?", (property_id,))

    return {"message": "Listing deleted successfully", "id": property_id}


@platform_router.get("/seller/dashboard", response_model=SellerDashboardResponse)
async def get_seller_dashboard(seller: Dict[str, Any] = Depends(require_seller)):
    """Return seller's own listings, received buyer inquiries, and summary metrics."""
    with get_connection() as conn:
        prop_rows = conn.execute(
            """
            SELECT p.*, u.name AS seller_name, u.phone AS seller_phone, u.email AS seller_email
            FROM properties p
            JOIN users u ON p.seller_id = u.id
            WHERE p.seller_id = ?
            ORDER BY p.created_at DESC, p.id DESC
            """,
            (seller["id"],),
        ).fetchall()

        properties = [row_to_property_dict(r) for r in prop_rows]

        inq_rows = conn.execute(
            """
            SELECT i.*, p.title AS property_title,
                   b.name AS buyer_name, b.email AS buyer_email, b.phone AS buyer_phone
            FROM inquiries i
            JOIN properties p ON i.property_id = p.id
            JOIN users b ON i.buyer_id = b.id
            WHERE p.seller_id = ?
            ORDER BY i.created_at DESC, i.id DESC
            """,
            (seller["id"],),
        ).fetchall()

        inquiries = [dict(r) for r in inq_rows]

    available_count = sum(1 for p in properties if p["status"] == "available")
    sold_count = sum(1 for p in properties if p["status"] == "sold")
    avg_diff = (
        round(sum(p["price_diff_percent"] for p in properties) / len(properties), 1)
        if properties
        else 0.0
    )

    return SellerDashboardResponse(
        properties=[PropertyResponse(**p) for p in properties],
        inquiries=[InquiryResponse(**inq) for inq in inquiries],
        stats={
            "total_listings": len(properties),
            "available_count": available_count,
            "sold_count": sold_count,
            "total_inquiries": len(inquiries),
            "avg_diff_percent": avg_diff,
        },
    )


# =====================================================================
# Buyer Inquiries & Wishlist (Protected: Logged-in Users)
# =====================================================================

@platform_router.post(
    "/properties/{property_id}/inquiries",
    response_model=InquiryResponse,
    status_code=status.HTTP_201_CREATED,
)
async def send_inquiry(
    property_id: int,
    payload: InquiryCreateRequest,
    buyer: Dict[str, Any] = Depends(get_current_user),
):
    """Send an inquiry message from a logged-in buyer to the property seller."""
    with get_connection() as conn:
        prop = conn.execute(
            "SELECT id, seller_id, title FROM properties WHERE id = ?", (property_id,)
        ).fetchone()
        if not prop:
            raise HTTPException(status_code=404, detail="Property listing not found.")

        if prop["seller_id"] == buyer["id"]:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="You cannot send an inquiry on your own property.",
            )

        created_at = now_iso()
        cursor = conn.execute(
            """
            INSERT INTO inquiries (property_id, buyer_id, message, created_at)
            VALUES (?, ?, ?, ?)
            """,
            (property_id, buyer["id"], payload.message, created_at),
        )
        inq_id = cursor.lastrowid

    return InquiryResponse(
        id=inq_id,
        property_id=property_id,
        property_title=prop["title"],
        buyer_id=buyer["id"],
        buyer_name=buyer["name"],
        buyer_email=buyer["email"],
        buyer_phone=buyer.get("phone") or "",
        message=payload.message,
        created_at=created_at,
    )


@platform_router.get("/favorites", response_model=List[PropertyResponse])
async def get_favorites(user: Dict[str, Any] = Depends(get_current_user)):
    """Return all properties saved in the logged-in user's wishlist."""
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT p.*, u.name AS seller_name, u.phone AS seller_phone, u.email AS seller_email
            FROM favorites f
            JOIN properties p ON f.property_id = p.id
            JOIN users u ON p.seller_id = u.id
            WHERE f.user_id = ?
            ORDER BY f.created_at DESC, f.id DESC
            """,
            (user["id"],),
        ).fetchall()

        fav_ids = {r["id"] for r in rows}
        items = [row_to_property_dict(r, fav_ids) for r in rows]

    return [PropertyResponse(**item) for item in items]


@platform_router.post("/favorites/{property_id}")
async def add_favorite(
    property_id: int,
    user: Dict[str, Any] = Depends(get_current_user),
):
    """Save a property to the user's wishlist."""
    with get_connection() as conn:
        prop = conn.execute(
            "SELECT id FROM properties WHERE id = ?", (property_id,)
        ).fetchone()
        if not prop:
            raise HTTPException(status_code=404, detail="Property listing not found.")

        conn.execute(
            """
            INSERT OR IGNORE INTO favorites (user_id, property_id, created_at)
            VALUES (?, ?, ?)
            """,
            (user["id"], property_id, now_iso()),
        )

    return {"favorited": True, "property_id": property_id}


@platform_router.delete("/favorites/{property_id}")
async def remove_favorite(
    property_id: int,
    user: Dict[str, Any] = Depends(get_current_user),
):
    """Remove a property from the user's wishlist."""
    with get_connection() as conn:
        conn.execute(
            "DELETE FROM favorites WHERE user_id = ? AND property_id = ?",
            (user["id"], property_id),
        )

    return {"favorited": False, "property_id": property_id}


# =====================================================================
# Basic Admin Moderation Endpoints
# =====================================================================

@platform_router.get("/admin/overview")
async def admin_overview(admin: Dict[str, Any] = Depends(require_admin)):
    """Return all users (excluding password hashes) and all listings for moderation."""
    with get_connection() as conn:
        users = [
            dict(r)
            for r in conn.execute(
                "SELECT id, name, email, role, phone, created_at FROM users ORDER BY created_at DESC"
            ).fetchall()
        ]
        prop_rows = conn.execute(
            """
            SELECT p.*, u.name AS seller_name, u.phone AS seller_phone, u.email AS seller_email
            FROM properties p
            JOIN users u ON p.seller_id = u.id
            ORDER BY p.created_at DESC
            """
        ).fetchall()
        properties = [row_to_property_dict(r) for r in prop_rows]

    return {"users": users, "properties": properties}


@platform_router.delete("/admin/users/{user_id}")
async def admin_delete_user(
    user_id: int,
    admin: Dict[str, Any] = Depends(require_admin),
):
    """Delete a non-admin user account."""
    if user_id == admin["id"]:
        raise HTTPException(status_code=400, detail="Cannot delete your own admin account.")

    with get_connection() as conn:
        user_row = conn.execute(
            "SELECT id, role FROM users WHERE id = ?", (user_id,)
        ).fetchone()
        if not user_row:
            raise HTTPException(status_code=404, detail="User not found.")
        if user_row["role"] == "admin":
            raise HTTPException(status_code=400, detail="Cannot delete another admin user.")

        conn.execute("DELETE FROM users WHERE id = ?", (user_id,))

    return {"message": "User removed", "id": user_id}


@platform_router.delete("/admin/properties/{property_id}")
async def admin_delete_property(
    property_id: int,
    admin: Dict[str, Any] = Depends(require_admin),
):
    """Remove any property listing as administrator."""
    with get_connection() as conn:
        row = conn.execute(
            "SELECT id, image_path FROM properties WHERE id = ?", (property_id,)
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Property not found.")
        _delete_local_image(row["image_path"])
        conn.execute("DELETE FROM properties WHERE id = ?", (property_id,))

    return {"message": "Listing removed by admin", "id": property_id}
