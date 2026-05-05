"""
Authentication helpers: JWT for dashboard users, API key for agents.
"""
import hashlib
import os
import secrets
from datetime import datetime, timezone, timedelta
from functools import wraps

import jwt
import bcrypt
from flask import request, jsonify, g

from config import Config, MongoDB


# ──────────────────────────────────────────────
# Password hashing
# ──────────────────────────────────────────────


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt(rounds=12)).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))


# ──────────────────────────────────────────────
# JWT for dashboard users
# ──────────────────────────────────────────────


def create_jwt(user_id: str, org_id: str, role: str) -> str:
    payload = {
        "sub": user_id,
        "org_id": org_id,
        "role": role,
        "iat": datetime.now(timezone.utc),
        "exp": datetime.now(timezone.utc) + timedelta(hours=24),
    }
    return jwt.encode(payload, Config.JWT_SECRET_KEY, algorithm="HS256")


def decode_jwt(token: str) -> dict | None:
    try:
        return jwt.decode(token, Config.JWT_SECRET_KEY, algorithms=["HS256"])
    except jwt.ExpiredSignatureError:
        return None
    except jwt.InvalidTokenError:
        return None


def jwt_required(f):
    """Decorator: dashboard user must provide valid JWT in Authorization header."""

    @wraps(f)
    def decorated(*args, **kwargs):
        auth_header = request.headers.get("Authorization", "")
        if not auth_header.startswith("Bearer "):
            return jsonify({"error": "Missing or invalid Authorization header"}), 401

        token = auth_header.split(" ", 1)[1]
        payload = decode_jwt(token)
        if payload is None:
            return jsonify({"error": "Invalid or expired token"}), 401

        # Attach user info to Flask global
        g.user_id = payload["sub"]
        g.org_id = payload["org_id"]
        g.role = payload["role"]

        return f(*args, **kwargs)

    return decorated


def admin_required(f):
    """Decorator: JWT required + user must be admin."""

    @wraps(f)
    @jwt_required
    def decorated(*args, **kwargs):
        if g.role != "admin":
            return jsonify({"error": "Admin privileges required"}), 403
        return f(*args, **kwargs)

    return decorated


# ──────────────────────────────────────────────
# API key authentication for agents
# ──────────────────────────────────────────────


def generate_api_key() -> tuple[str, str]:
    """Returns (raw_key, sha256_hash). Store the hash, return the raw key once."""
    raw_key = "ka_" + secrets.token_hex(32)
    key_hash = hashlib.sha256(raw_key.encode("utf-8")).hexdigest()
    return raw_key, key_hash


def hash_api_key(raw_key: str) -> str:
    return hashlib.sha256(raw_key.encode("utf-8")).hexdigest()


def api_key_required(f):
    """Decorator: agent must provide valid API key in X-API-Key header."""
    @wraps(f)
    def decorated(*args, **kwargs):
        api_key = request.headers.get("X-API-Key", "").strip()
        if not api_key:
            logger.warning("Agent request missing X-API-Key header")
            return jsonify({"error": "Missing X-API-Key header"}), 401
        
        key_hash = hashlib.sha256(api_key.encode("utf-8")).hexdigest()
        db = MongoDB.get_db()
        key_doc = db.api_keys.find_one({"key_hash": key_hash, "active": True})
        
        if not key_doc:
            logger.warning("Unauthorized agent access attempt with key: %s...", api_key[:10])
            return jsonify({"error": "Invalid or deactivated API key"}), 401

        # Check expiration
        expires_at = key_doc.get("expires_at")
        if expires_at:
            # Ensure expires_at is timezone-aware (UTC)
            if expires_at.tzinfo is None:
                expires_at = expires_at.replace(tzinfo=timezone.utc)
            
            # Compare with current UTC time
            if expires_at < datetime.now(timezone.utc):
                logger.warning("Agent used expired API key: %s", key_doc["name"])
                return jsonify({"error": "API key expired"}), 401

        g.org_id = key_doc["org_id"]
        g.api_key_id = str(key_doc["_id"])
        g.api_key_permissions = key_doc.get("permissions", [])

        return f(*args, **kwargs)
    return decorated