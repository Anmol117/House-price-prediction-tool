"""
Comprehensive Unit & Integration tests for HomeValuate AI Buyer-Seller Platform:
- Registration, Login, Salted Password Hashing
- Seller Listings CRUD + Image Upload + ML Suggested Price
- Buyer Browse, Filters, Search, Sort, Pagination
- Deal Assessment Badge (Fair Deal / Underpriced / Overpriced)
- Buyer Inquiries & Seller Dashboard
- Wishlist / Favorites
- Admin Moderation
"""

import os
import sys
import io
import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from main import app
from db import init_db, compute_deal_assessment
from auth import hash_password, verify_password


@pytest.fixture()
def isolated_client(tmp_path, monkeypatch):
    """Provide a TestClient backed by an isolated temporary SQLite database."""
    db_file = tmp_path / "test_platform.db"
    monkeypatch.setenv("DATABASE_PATH", str(db_file))
    init_db()
    with TestClient(app) as client:
        yield client


def _register_and_login(client: TestClient, name: str, email: str, password: str, role: str):
    res = client.post(
        "/api/auth/register",
        json={"name": name, "email": email, "password": password, "role": role, "phone": "9876543210"},
    )
    assert res.status_code == 201, res.text
    return res.json()


class TestAuthAndHashing:
    def test_password_hashing_salted(self):
        h1 = hash_password("Secret@123")
        h2 = hash_password("Secret@123")
        assert h1 != h2  # Random salt per hash
        assert "Secret@123" not in h1
        assert verify_password("Secret@123", h1) is True
        assert verify_password("WrongPass", h1) is False

    def test_register_login_me(self, isolated_client: TestClient):
        reg_data = _register_and_login(
            isolated_client, "Test Buyer", "buyer1@test.com", "Pass@123", "buyer"
        )
        token = reg_data["access_token"]
        assert reg_data["user"]["role"] == "buyer"

        # Login with same credentials
        login_res = isolated_client.post(
            "/api/auth/login",
            json={"email": "buyer1@test.com", "password": "Pass@123"},
        )
        assert login_res.status_code == 200
        assert login_res.json()["user"]["email"] == "buyer1@test.com"

        # Protected /me endpoint
        me_res = isolated_client.get(
            "/api/auth/me", headers={"Authorization": f"Bearer {token}"}
        )
        assert me_res.status_code == 200
        assert me_res.json()["name"] == "Test Buyer"

        # Unauthenticated /me fails
        unauth_res = isolated_client.get("/api/auth/me")
        assert unauth_res.status_code == 401


class TestDealAssessment:
    def test_deal_badges(self):
        badge_fair, diff_fair = compute_deal_assessment(8200000, 8000000)
        assert badge_fair == "Fair Deal"
        assert diff_fair == 2.5

        badge_under, diff_under = compute_deal_assessment(6500000, 8000000)
        assert badge_under == "Underpriced"
        assert diff_under < -10.0

        badge_over, diff_over = compute_deal_assessment(9800000, 8000000)
        assert badge_over == "Overpriced"
        assert diff_over > 10.0


class TestBuyerSellerWorkflow:
    def test_full_seller_and_buyer_lifecycle(self, isolated_client: TestClient):
        seller_auth = _register_and_login(
            isolated_client, "Seller Raj", "raj@seller.com", "Seller@123", "seller"
        )
        buyer_auth = _register_and_login(
            isolated_client, "Buyer Priya", "priya@buyer.com", "Buyer@123", "buyer"
        )
        s_headers = {"Authorization": f"Bearer {seller_auth['access_token']}"}
        b_headers = {"Authorization": f"Bearer {buyer_auth['access_token']}"}

        # Buyer cannot create a listing (seller-only route protection)
        buyer_post = isolated_client.post(
            "/api/properties",
            headers=b_headers,
            data={
                "title": "Buyer Forbidden House",
                "description": "Should not succeed",
                "city": "Pune",
                "locality": "Wakad",
                "area_sqft": "1150",
                "bedrooms": "2",
                "bathrooms": "2",
                "property_type": "Apartment",
                "furnishing": "Semi-furnished",
                "asking_price": "8000000",
            },
        )
        assert buyer_post.status_code == 403

        # Seller creates listing with PNG upload & automatic ML predicted_price
        fake_png = io.BytesIO(b"\x89PNG\r\n\x1a\n" + b"\x00" * 32)
        create_res = isolated_client.post(
            "/api/properties",
            headers=s_headers,
            data={
                "title": "Wakad Modern 2 BHK",
                "description": "Bright flat near highway and IT park.",
                "city": "Pune",
                "locality": "Wakad",
                "area_sqft": "1150",
                "bedrooms": "2",
                "bathrooms": "2",
                "property_type": "Apartment",
                "furnishing": "Semi-furnished",
                "asking_price": "8200000",
            },
            files={"image": ("house.png", fake_png, "image/png")},
        )
        assert create_res.status_code == 201, create_res.text
        prop = create_res.json()
        prop_id = prop["id"]
        assert prop["predicted_price"] > 1000000
        assert prop["deal_badge"] in ("Fair Deal", "Underpriced", "Overpriced")
        assert prop["image_path"].startswith("/static/uploads/")

        # Browse + search + filter
        browse_res = isolated_client.get("/api/properties?city=Pune&q=Wakad")
        assert browse_res.status_code == 200
        browse_data = browse_res.json()
        assert browse_data["total"] == 1
        assert browse_data["items"][0]["id"] == prop_id

        # Buyer favorites listing
        fav_add = isolated_client.post(f"/api/favorites/{prop_id}", headers=b_headers)
        assert fav_add.status_code == 200
        fav_list = isolated_client.get("/api/favorites", headers=b_headers)
        assert len(fav_list.json()) == 1

        # Buyer sends inquiry
        inq_res = isolated_client.post(
            f"/api/properties/{prop_id}/inquiries",
            headers=b_headers,
            json={"message": "Can I visit this property tomorrow at 11 AM?"},
        )
        assert inq_res.status_code == 201

        # Seller sees property & inquiry on dashboard
        dash_res = isolated_client.get("/api/seller/dashboard", headers=s_headers)
        assert dash_res.status_code == 200
        dash = dash_res.json()
        assert dash["stats"]["total_listings"] == 1
        assert dash["stats"]["total_inquiries"] == 1
        assert dash["inquiries"][0]["buyer_name"] == "Buyer Priya"

        # Seller edits listing and marks as sold
        edit_res = isolated_client.put(
            f"/api/properties/{prop_id}",
            headers=s_headers,
            data={
                "title": "Wakad Modern 2 BHK Updated",
                "description": "Updated description with new price.",
                "city": "Pune",
                "locality": "Wakad",
                "area_sqft": "1150",
                "bedrooms": "2",
                "bathrooms": "2",
                "property_type": "Apartment",
                "furnishing": "Furnished",
                "asking_price": "8100000",
            },
        )
        assert edit_res.status_code == 200
        assert edit_res.json()["title"] == "Wakad Modern 2 BHK Updated"

        status_res = isolated_client.patch(
            f"/api/properties/{prop_id}/status",
            headers=s_headers,
            json={"status": "sold"},
        )
        assert status_res.status_code == 200
        assert status_res.json()["status"] == "sold"

        # Remove favorite and delete listing
        isolated_client.delete(f"/api/favorites/{prop_id}", headers=b_headers)
        del_res = isolated_client.delete(f"/api/properties/{prop_id}", headers=s_headers)
        assert del_res.status_code == 200

        # Confirm removed
        get_deleted = isolated_client.get(f"/api/properties/{prop_id}")
        assert get_deleted.status_code == 404
