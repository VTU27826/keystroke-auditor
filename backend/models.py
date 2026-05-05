"""
Document schemas and validation helpers for MongoDB collections.
Uses Pydantic for input validation while storing as raw dicts.
"""
from datetime import datetime, timezone
from typing import Optional
from pydantic import BaseModel, Field, EmailStr, field_validator
import re


# ──────────────────────────────────────────────
# Validation models (used for API input parsing)
# ──────────────────────────────────────────────


class OrganizationCreate(BaseModel):
    org_name: str = Field(..., min_length=1, max_length=128)
    org_slug: str = Field(..., min_length=2, max_length=64)
    owner_email: EmailStr
    plan: str = Field(default="free", pattern=r"^(free|pro|enterprise)$")


class UserCreate(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=8)
    full_name: str = Field(..., min_length=1, max_length=128)
    role: str = Field(default="viewer", pattern=r"^(admin|viewer|manager)$")


class APIKeyCreate(BaseModel):
    label: str = Field(..., min_length=1, max_length=64)
    permissions: list[str] = Field(default_factory=lambda: ["log:write"])


class SessionStart(BaseModel):
    agent_id: str = Field(..., min_length=1, max_length=64)
    hostname: str = Field(..., min_length=1, max_length=255)
    os_platform: str = Field(default="unknown", max_length=64)
    metadata: dict = Field(default_factory=dict)


class KeystrokeBatch(BaseModel):
    session_id: str
    strokes: list[dict] = Field(..., min_length=1, max_length=5000)

    @field_validator("strokes")
    @classmethod
    def validate_strokes(cls, v):
        for i, s in enumerate(v):
            if "key" not in s:
                raise ValueError(f"Stroke {i}: missing 'key' field")
            if "captured_at" not in s:
                raise ValueError(f"Stroke {i}: missing 'captured_at' field")
        return v


class AlertRuleCreate(BaseModel):
    rule_name: str = Field(..., min_length=1, max_length=64)
    keyword_pattern: Optional[str] = None
    min_wpm: Optional[int] = Field(None, ge=0)
    max_idle_seconds: Optional[int] = Field(None, ge=0)
    enabled: bool = True

    @field_validator("keyword_pattern")
    @classmethod
    def validate_regex(cls, v):
        if v is not None:
            try:
                re.compile(v)
            except re.error as exc:
                raise ValueError(f"Invalid regex: {exc}") from exc
        return v


# ──────────────────────────────────────────────
# Document builders (return dicts for MongoDB)
# ──────────────────────────────────────────────


def build_organization_doc(org: OrganizationCreate) -> dict:
    now = datetime.now(timezone.utc)
    return {
        "org_name": org.org_name,
        "org_slug": org.org_slug,
        "owner_email": org.owner_email,
        "plan": org.plan,
        "created_at": now,
        "updated_at": now,
        "settings": {
            "max_users": 5 if org.plan == "free" else 50,
            "retention_days": 30 if org.plan == "free" else 90,
            "email_digest_enabled": True,
        },
        "billing": {
            "status": "active",
            "stripe_customer_id": None,
        },
    }


def build_user_doc(user: UserCreate, org_id: str, password_hash: str) -> dict:
    now = datetime.now(timezone.utc)
    return {
        "org_id": org_id,
        "email": user.email,
        "password_hash": password_hash,
        "full_name": user.full_name,
        "role": user.role,
        "created_at": now,
        "last_login": None,
        "mfa_enabled": False,
        "mfa_secret": None,
        "is_active": True,
    }


def build_session_doc(session: SessionStart, org_id: str, api_key_id: str) -> dict:
    now = datetime.now(timezone.utc)
    return {
        "org_id": org_id,
        "api_key_id": api_key_id,
        "agent_id": session.agent_id,
        "hostname": session.hostname,
        "os_platform": session.os_platform,
        "metadata": session.metadata,
        "status": "active",
        "started_at": now,
        "stopped_at": None,
        "keystroke_count": 0,
    }


def build_keystroke_doc(
    org_id: str, session_id: str, stroke: dict
) -> dict:
    return {
        "org_id": org_id,
        "session_id": session_id,
        "key": stroke.get("key", ""),
        "window_title": stroke.get("window_title", ""),
        "process_name": stroke.get("process_name", ""),
        "captured_at": stroke.get("captured_at"),
        "received_at": datetime.now(timezone.utc),
    }