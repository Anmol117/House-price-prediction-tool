"""
Database Seed Script for HomeValuate AI.
Populates 3 demo users (buyer, seller, admin), 10 Indian metropolitan listings
with real ML-predicted benchmark prices and architectural SVG images, plus sample inquiries & favorites.
"""

import os
import sys
import json

# Ensure backend directory is on import path
BACKEND_DIR = os.path.dirname(os.path.abspath(__file__))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

from db import init_db, get_connection, now_iso
from auth import hash_password
from models import ModelServer

UPLOAD_DIR = os.path.join(BACKEND_DIR, "static", "uploads")


def _generate_property_svg(filename: str, title: str, city: str, locality: str, bhk: int, prop_type: str, palette_idx: int) -> str:
    """Create a crisp architectural SVG illustration for seeded demo listings."""
    os.makedirs(UPLOAD_DIR, exist_ok=True)
    palettes = [
        ("#1e3a8a", "#0d9488", "#dbeafe"),
        ("#0f172a", "#2563eb", "#e0e7ff"),
        ("#115e59", "#0ea5e9", "#ccfbf1"),
        ("#312e81", "#14b8a6", "#e0f2fe"),
        ("#1e293b", "#0284c7", "#f1f5f9"),
    ]
    c1, c2, accent = palettes[palette_idx % len(palettes)]

    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500" width="800" height="500">
  <defs>
    <linearGradient id="bg{palette_idx}" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="{c1}" />
      <stop offset="100%" stop-color="{c2}" />
    </linearGradient>
  </defs>
  <rect width="800" height="500" fill="url(#bg{palette_idx})" />
  <circle cx="680" cy="95" r="70" fill="{accent}" opacity="0.16" />
  <circle cx="130" cy="410" r="110" fill="{accent}" opacity="0.10" />
  <!-- Stylized skyline / residential towers -->
  <g fill="#ffffff" opacity="0.18">
    <rect x="80" y="210" width="110" height="290" rx="6" />
    <rect x="210" y="150" width="145" height="350" rx="6" />
    <rect x="375" y="185" width="130" height="315" rx="6" />
    <rect x="525" y="130" width="160" height="370" rx="6" />
  </g>
  <!-- Highlighted Home Card Icon -->
  <g transform="translate(530, 195)">
    <polygon points="90,0 180,70 155,70 155,155 25,155 25,70 0,70" fill="#ffffff" opacity="0.92" />
    <rect x="72" y="102" width="36" height="53" rx="3" fill="{c1}" />
    <rect x="44" y="75" width="24" height="22" rx="2" fill="{c2}" />
    <rect x="112" y="75" width="24" height="22" rx="2" fill="{c2}" />
  </g>
  <!-- Text Overlay -->
  <rect x="44" y="42" width="170" height="34" rx="17" fill="#ffffff" opacity="0.22" />
  <text x="129" y="64" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="14" font-weight="700" fill="#ffffff">{bhk} BHK {prop_type.upper()}</text>
  <text x="46" y="340" font-family="Inter, Arial, sans-serif" font-size="30" font-weight="800" fill="#ffffff">{city}</text>
  <text x="46" y="378" font-family="Inter, Arial, sans-serif" font-size="20" font-weight="600" fill="{accent}">{locality}</text>
  <text x="46" y="425" font-family="Inter, Arial, sans-serif" font-size="15" fill="#ffffff" opacity="0.88">{title[:48]}</text>
</svg>
"""
    filepath = os.path.join(UPLOAD_DIR, filename)
    with open(filepath, "w", encoding="utf-8") as f:
        f.write(svg)
    return f"/static/uploads/{filename}"


def seed_database(force: bool = False) -> bool:
    """
    Seed database with demo users and Indian properties if empty (or force=True).
    Returns True if data was inserted, False if skipped.
    """
    init_db()

    with get_connection() as conn:
        existing_props = conn.execute("SELECT COUNT(*) AS c FROM properties").fetchone()["c"]
        if existing_props > 0 and not force:
            return False

        if force:
            conn.executescript(
                """
                DELETE FROM favorites;
                DELETE FROM inquiries;
                DELETE FROM prediction_logs;
                DELETE FROM properties;
                DELETE FROM users;
                """
            )

        # Load ML model so predicted_price values are genuinely model-computed
        ms = ModelServer()
        model_path = os.path.join(BACKEND_DIR, "models", "model.joblib")
        if os.path.exists(model_path):
            ms.load_model(model_path)

        created = now_iso()

        # 1. Insert demo users
        users_data = [
            ("Ananya Sharma", "buyer@demo.com", "Buyer@123", "buyer", "+91 98201 11223"),
            ("Rohan Kulkarni", "seller@demo.com", "Seller@123", "seller", "+91 98765 43210"),
            ("Admin User", "admin@demo.com", "Admin@123", "admin", "+91 99000 00001"),
        ]

        user_ids = {}
        for name, email, pw, role, phone in users_data:
            existing_u = conn.execute(
                "SELECT id FROM users WHERE email = ?", (email,)
            ).fetchone()
            if existing_u:
                user_ids[email] = existing_u["id"]
            else:
                cur = conn.execute(
                    """
                    INSERT INTO users (name, email, password_hash, role, phone, created_at)
                    VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    (name, email, hash_password(pw), role, phone, created),
                )
                user_ids[email] = cur.lastrowid

        seller_id = user_ids["seller@demo.com"]
        buyer_id = user_ids["buyer@demo.com"]

        # 2. Seed 10 realistic Indian metro listings (with Fair, Underpriced & Overpriced examples)
        sample_listings = [
            {
                "title": "Sunlit 2 BHK Apartment near IT Park",
                "description": "Well-ventilated east-facing apartment in a gated society with clubhouse, covered car parking, and 24x7 security.",
                "city": "Pune",
                "locality": "Wakad",
                "area_sqft": 1150,
                "bedrooms": 2,
                "bathrooms": 2,
                "property_type": "Apartment",
                "furnishing": "Semi-furnished",
                "price_multiplier": 1.00,  # Fair Deal (~82L)
            },
            {
                "title": "Spacious 3 BHK Corner Flat in Baner",
                "description": "Premium residential tower close to Balewadi High Street. Modular kitchen, balconies in all rooms, and gym access.",
                "city": "Pune",
                "locality": "Baner",
                "area_sqft": 1620,
                "bedrooms": 3,
                "bathrooms": 3,
                "property_type": "Apartment",
                "furnishing": "Furnished",
                "price_multiplier": 0.84,  # Underpriced
            },
            {
                "title": "Modern 3 BHK Lake-View Residence",
                "description": "Close to tech corridors, metro station, and international schools. Includes Italian marble living area and two parking slots.",
                "city": "Bengaluru",
                "locality": "Whitefield",
                "area_sqft": 1750,
                "bedrooms": 3,
                "bathrooms": 3,
                "property_type": "Apartment",
                "furnishing": "Semi-furnished",
                "price_multiplier": 0.98,  # Fair Deal
            },
            {
                "title": "Luxury Independent Villa in Indiranagar",
                "description": "Rare designer villa with private landscaped courtyard, solar water heating, and custom woodwork.",
                "city": "Bengaluru",
                "locality": "Indiranagar",
                "area_sqft": 2800,
                "bedrooms": 4,
                "bathrooms": 4,
                "property_type": "Villa",
                "furnishing": "Furnished",
                "price_multiplier": 1.22,  # Overpriced
            },
            {
                "title": "Skyline 2 BHK in Andheri West",
                "description": "Prime Mumbai location 5 mins from metro line. High floor with sea breeze, modular cabinets, and security.",
                "city": "Mumbai",
                "locality": "Andheri West",
                "area_sqft": 1050,
                "bedrooms": 2,
                "bathrooms": 2,
                "property_type": "Apartment",
                "furnishing": "Semi-furnished",
                "price_multiplier": 1.03,  # Fair Deal
            },
            {
                "title": "Powai Lakeside 3 BHK Family Home",
                "description": "Overlooking Hiranandani greenery with jogging track, swimming pool, and uninterrupted power backup.",
                "city": "Mumbai",
                "locality": "Powai",
                "area_sqft": 1580,
                "bedrooms": 3,
                "bathrooms": 3,
                "property_type": "Apartment",
                "furnishing": "Furnished",
                "price_multiplier": 0.86,  # Underpriced
            },
            {
                "title": "Newly Built 3 BHK Builder Floor",
                "description": "Freehold corner builder floor with stilt parking, lift access, and wide road frontage in Sector 10.",
                "city": "Delhi NCR",
                "locality": "Dwarka",
                "area_sqft": 1500,
                "bedrooms": 3,
                "bathrooms": 2,
                "property_type": "Builder Floor",
                "furnishing": "Unfurnished",
                "price_multiplier": 0.96,  # Fair Deal
            },
            {
                "title": "Smart 3 BHK Home near Financial District",
                "description": "High-rise gated community offering co-working lounge, EV charging, and proximity to Outer Ring Road.",
                "city": "Hyderabad",
                "locality": "Gachibowli",
                "area_sqft": 1850,
                "bedrooms": 3,
                "bathrooms": 3,
                "property_type": "Apartment",
                "furnishing": "Semi-furnished",
                "price_multiplier": 1.18,  # Overpriced
            },
            {
                "title": "Cozy 2 BHK Ready-to-Move Apartment",
                "description": "Peaceful residential street close to Velachery MRTS station, hospitals, and shopping malls.",
                "city": "Chennai",
                "locality": "Velachery",
                "area_sqft": 1120,
                "bedrooms": 2,
                "bathrooms": 2,
                "property_type": "Apartment",
                "furnishing": "Unfurnished",
                "price_multiplier": 1.02,  # Fair Deal
            },
            {
                "title": "Heritage-Inspired Independent House",
                "description": "Well-maintained two-storey home with terrace garden, serene neighborhood, and strong resale appreciation.",
                "city": "Pune",
                "locality": "Kothrud",
                "area_sqft": 2100,
                "bedrooms": 4,
                "bathrooms": 3,
                "property_type": "Independent House",
                "furnishing": "Semi-furnished",
                "price_multiplier": 0.87,  # Underpriced
            },
        ]

        inserted_prop_ids = []
        for idx, item in enumerate(sample_listings, start=1):
            features = {
                "area_sqft": float(item["area_sqft"]),
                "bhk": int(item["bedrooms"]),
                "bathrooms": float(item["bathrooms"]),
                "city": item["city"],
                "locality": item["locality"],
                "property_type": item["property_type"],
                "furnishing": item["furnishing"],
            }
            if ms.is_loaded:
                pred_price, _, _ = ms.predict(features)
            else:
                pred_price = round(item["area_sqft"] * 7500.0, 2)

            # Round asking price nicely to nearest 50,000 INR
            asking_price = round((pred_price * item["price_multiplier"]) / 50000.0) * 50000.0
            image_url = _generate_property_svg(
                f"seed_{idx}.svg",
                item["title"],
                item["city"],
                item["locality"],
                item["bedrooms"],
                item["property_type"],
                idx - 1,
            )

            cur = conn.execute(
                """
                INSERT INTO properties (
                    seller_id, title, description, city, locality,
                    area_sqft, bedrooms, bathrooms, property_type, furnishing,
                    asking_price, predicted_price, image_path, status, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'available', ?)
                """,
                (
                    seller_id,
                    item["title"],
                    item["description"],
                    item["city"],
                    item["locality"],
                    float(item["area_sqft"]),
                    int(item["bedrooms"]),
                    float(item["bathrooms"]),
                    item["property_type"],
                    item["furnishing"],
                    float(asking_price),
                    round(float(pred_price), 2),
                    image_url,
                    created,
                ),
            )
            inserted_prop_ids.append(cur.lastrowid)

            # Log baseline prediction entry
            conn.execute(
                """
                INSERT INTO prediction_logs (user_id, inputs, predicted_price, created_at)
                VALUES (?, ?, ?, ?)
                """,
                (seller_id, json.dumps(features), round(float(pred_price), 2), created),
            )

        # 3. Sample inquiries and favorites for immediate demo showcase
        if len(inserted_prop_ids) >= 3:
            conn.execute(
                """
                INSERT INTO inquiries (property_id, buyer_id, message, created_at)
                VALUES (?, ?, ?, ?)
                """,
                (
                    inserted_prop_ids[0],
                    buyer_id,
                    "Hi Rohan, is the car parking covered and is this flat available for a site visit this Saturday?",
                    created,
                ),
            )
            conn.execute(
                """
                INSERT INTO inquiries (property_id, buyer_id, message, created_at)
                VALUES (?, ?, ?, ?)
                """,
                (
                    inserted_prop_ids[1],
                    buyer_id,
                    "Hello! Interested in the 3 BHK Baner property. Is the asking price negotiable for immediate closure?",
                    created,
                ),
            )
            conn.execute(
                "INSERT OR IGNORE INTO favorites (user_id, property_id, created_at) VALUES (?, ?, ?)",
                (buyer_id, inserted_prop_ids[0], created),
            )
            conn.execute(
                "INSERT OR IGNORE INTO favorites (user_id, property_id, created_at) VALUES (?, ?, ?)",
                (buyer_id, inserted_prop_ids[1], created),
            )

    return True


if __name__ == "__main__":
    force_flag = "--force" in sys.argv
    did_seed = seed_database(force=force_flag)
    if did_seed:
        print("Database seeded successfully with 3 demo users and 10 Indian property listings.")
    else:
        print("Database already contains listings. Pass --force to reset and reseed.")
