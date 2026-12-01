"""
SQLite Database layer for HomeValuate AI Buyer-Seller Real Estate Platform.
Uses Python's built-in sqlite3 module (zero external database dependencies).
"""

import os
import json
import sqlite3
from datetime import datetime, timezone
from contextlib import contextmanager
from typing import Optional, Dict, Any, List, Tuple

# Default SQLite database path inside backend/
DEFAULT_DB_PATH = os.path.abspath(os.path.join(os.path.dirname(__file__), "house_platform.db"))


def get_db_path() -> str:
    """Return configured SQLite database file path."""
    env_path = os.getenv("DATABASE_PATH", "").strip()
    if env_path:
        if not os.path.isabs(env_path):
            return os.path.abspath(os.path.join(os.path.dirname(__file__), env_path))
        return env_path
    return DEFAULT_DB_PATH


@contextmanager
def get_connection():
    """
    Context manager yielding a sqlite3 connection with row_factory set to sqlite3.Row
    and foreign key constraints enabled.
    """
    conn = sqlite3.connect(get_db_path(), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db() -> None:
    """Create all platform tables if they do not already exist."""
    with get_connection() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                email TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL CHECK(role IN ('buyer', 'seller', 'admin')),
                phone TEXT DEFAULT '',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS properties (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                seller_id INTEGER NOT NULL,
                title TEXT NOT NULL,
                description TEXT NOT NULL,
                city TEXT NOT NULL,
                locality TEXT NOT NULL,
                area_sqft REAL NOT NULL,
                bedrooms INTEGER NOT NULL,
                bathrooms REAL NOT NULL,
                property_type TEXT NOT NULL DEFAULT 'Apartment',
                furnishing TEXT NOT NULL DEFAULT 'Semi-furnished',
                asking_price REAL NOT NULL,
                predicted_price REAL NOT NULL,
                image_path TEXT DEFAULT '',
                status TEXT NOT NULL DEFAULT 'available' CHECK(status IN ('available', 'sold')),
                created_at TEXT NOT NULL,
                FOREIGN KEY (seller_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS inquiries (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                property_id INTEGER NOT NULL,
                buyer_id INTEGER NOT NULL,
                message TEXT NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE CASCADE,
                FOREIGN KEY (buyer_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS favorites (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                property_id INTEGER NOT NULL,
                created_at TEXT NOT NULL,
                UNIQUE(user_id, property_id),
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
                FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS prediction_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER,
                inputs TEXT NOT NULL,
                predicted_price REAL NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
            );
            """
        )


def now_iso() -> str:
    """Return current UTC ISO-8601 timestamp."""
    return datetime.now(timezone.utc).isoformat()


def compute_deal_assessment(asking_price: float, predicted_price: float) -> Tuple[str, float]:
    """
    Compare seller's asking price against AI predicted price.

    Returns:
        Tuple of (deal_badge, price_diff_percent)
        - Within +/-10%: 'Fair Deal'
        - More than 10% below predicted price: 'Underpriced'
        - More than 10% above predicted price: 'Overpriced'
    """
    if not predicted_price or predicted_price <= 0:
        return ("Fair Deal", 0.0)

    diff_pct = ((asking_price - predicted_price) / predicted_price) * 100.0
    diff_pct_rounded = round(diff_pct, 1)

    if diff_pct < -10.0:
        return ("Underpriced", diff_pct_rounded)
    if diff_pct > 10.0:
        return ("Overpriced", diff_pct_rounded)
    return ("Fair Deal", diff_pct_rounded)


def row_to_property_dict(row: sqlite3.Row, favorite_ids: Optional[set] = None) -> Dict[str, Any]:
    """Serialize a joined property database row to a response dictionary."""
    d = dict(row)
    deal_badge, price_diff_pct = compute_deal_assessment(
        float(d["asking_price"]), float(d["predicted_price"])
    )
    d["deal_badge"] = deal_badge
    d["price_diff_percent"] = price_diff_pct
    if favorite_ids is not None:
        d["is_favorited"] = d["id"] in favorite_ids
    else:
        d["is_favorited"] = bool(d.get("is_favorited", False))
    return d


def log_prediction(inputs: Dict[str, Any], predicted_price: float, user_id: Optional[int] = None) -> None:
    """Insert a record into prediction_logs table safely."""
    try:
        with get_connection() as conn:
            conn.execute(
                """
                INSERT INTO prediction_logs (user_id, inputs, predicted_price, created_at)
                VALUES (?, ?, ?, ?)
                """,
                (user_id, json.dumps(inputs), float(predicted_price), now_iso()),
            )
    except Exception:
        # Never allow logging failures to interfere with prediction endpoint
        pass


def get_user_favorite_ids(conn: sqlite3.Connection, user_id: Optional[int]) -> set:
    """Return set of property IDs wishlisted by user."""
    if not user_id:
        return set()
    rows = conn.execute(
        "SELECT property_id FROM favorites WHERE user_id = ?", (user_id,)
    ).fetchall()
    return {row["property_id"] for row in rows}
