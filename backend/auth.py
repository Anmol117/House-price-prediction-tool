"""
Authentication & Authorization utilities for HomeValuate AI.
Uses Python standard library (hashlib PBKDF2-HMAC-SHA256 + HMAC-SHA256 signed tokens)
so no external auth/crypto dependencies are required.
"""

import os
import hmac
import json
import time
import base64
import hashlib
import secrets
from typing import Optional, Dict, Any
from fastapi import Depends, HTTPException, Request, status

from db import get_connection

# Runtime-generated secret fallback ensures no hardcoded secret key exists in source code.
_RUNTIME_FALLBACK_SECRET = secrets.token_hex(32)
TOKEN_EXPIRY_SECONDS = 60 * 60 * 24 * 7  # 7 days


def get_secret_key() -> bytes:
    """Fetch signing secret from environment SECRET_KEY or runtime fallback."""
    configured = os.getenv("SECRET_KEY", "").strip()
    secret = configured if configured else _RUNTIME_FALLBACK_SECRET
    return secret.encode("utf-8")


def hash_password(password: str) -> str:
    """
    Hash password using salted PBKDF2-HMAC-SHA256 (100,000 iterations).
    Format: pbkdf2_sha256$<hex_salt>$<hex_digest>
    """
    salt = secrets.token_bytes(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 100_000)
    return f"pbkdf2_sha256${salt.hex()}${dk.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    """Verify plaintext password against stored PBKDF2-HMAC-SHA256 hash."""
    try:
        algorithm, salt_hex, digest_hex = stored_hash.split("$", 2)
        if algorithm != "pbkdf2_sha256":
            return False
        salt = bytes.fromhex(salt_hex)
        expected = bytes.fromhex(digest_hex)
        candidate = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 100_000)
        return hmac.compare_digest(candidate, expected)
    except Exception:
        return False


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(data: str) -> bytes:
    padding = "=" * ((4 - len(data) % 4) % 4)
    return base64.urlsafe_b64decode(data + padding)


def create_access_token(user_id: int, email: str, role: str) -> str:
    """Create a signed HMAC-SHA256 bearer token."""
    payload = {
        "sub": user_id,
        "email": email,
        "role": role,
        "exp": int(time.time()) + TOKEN_EXPIRY_SECONDS,
    }
    payload_bytes = json.dumps(payload, separators=(",", ":")).encode("utf-8")
    payload_b64 = _b64url_encode(payload_bytes)
    sig = hmac.new(get_secret_key(), payload_b64.encode("ascii"), hashlib.sha256).digest()
    sig_b64 = _b64url_encode(sig)
    return f"{payload_b64}.{sig_b64}"


def decode_access_token(token: str) -> Optional[Dict[str, Any]]:
    """Verify signature & expiration and return decoded payload, or None if invalid."""
    try:
        payload_b64, sig_b64 = token.split(".", 1)
        expected_sig = hmac.new(
            get_secret_key(), payload_b64.encode("ascii"), hashlib.sha256
        ).digest()
        provided_sig = _b64url_decode(sig_b64)
        if not hmac.compare_digest(expected_sig, provided_sig):
            return None
        payload = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
        if payload.get("exp", 0) < int(time.time()):
            return None
        return payload
    except Exception:
        return None


def _extract_token(request: Request) -> Optional[str]:
    """Extract Bearer token from Authorization header."""
    auth_header = request.headers.get("Authorization", "")
    if auth_header.lower().startswith("bearer "):
        return auth_header[7:].strip()
    return None


def get_optional_user(request: Request) -> Optional[Dict[str, Any]]:
    """Return authenticated user dict from DB if valid Bearer token is present, else None."""
    token = _extract_token(request)
    if not token:
        return None
    payload = decode_access_token(token)
    if not payload:
        return None

    user_id = payload.get("sub")
    if not user_id:
        return None

    with get_connection() as conn:
        row = conn.execute(
            "SELECT id, name, email, role, phone, created_at FROM users WHERE id = ?",
            (user_id,),
        ).fetchone()
        return dict(row) if row else None


def get_current_user(request: Request) -> Dict[str, Any]:
    """FastAPI dependency requiring a valid authenticated user."""
    user = get_optional_user(request)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. Please log in.",
        )
    return user


def require_seller(user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    """FastAPI dependency restricting access to sellers (and admins)."""
    if user.get("role") not in ("seller", "admin"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Seller account required for this action.",
        )
    return user


def require_admin(user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    """FastAPI dependency restricting access to admin accounts."""
    if user.get("role") != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator access required.",
        )
    return user
