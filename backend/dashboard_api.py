"""
Dashboard-facing API endpoints — JWT-authenticated.
"""
from datetime import datetime, timezone

from flask import Blueprint, request, jsonify, g

from config import MongoDB
from auth import jwt_required, admin_required, hash_password, create_jwt, verify_password
from models import (
    OrganizationCreate,
    UserCreate,
    AlertRuleCreate,
    build_organization_doc,
    build_user_doc,
)

dashboard = Blueprint("dashboard", __name__, url_prefix="/api")


# ──────────────────────────────────────────────
# Auth
# ──────────────────────────────────────────────


@dashboard.route("/auth/login", methods=["POST"])
def login():
    data = request.get_json(silent=True) or {}
    email = data.get("email", "")
    password = data.get("password", "")

    if not email or not password:
        return jsonify({"error": "Email and password required"}), 400

    db = MongoDB.get_db()
    user = db.users.find_one({"email": email})

    if user is None or not verify_password(password, user["password_hash"]):
        return jsonify({"error": "Invalid credentials"}), 401

    if not user.get("is_active", True):
        return jsonify({"error": "Account deactivated"}), 403

    # Update last_login
    db.users.update_one(
        {"_id": user["_id"]},
        {"$set": {"last_login": datetime.now(timezone.utc)}},
    )

    token = create_jwt(
        user_id=str(user["_id"]),
        org_id=user["org_id"],
        role=user["role"],
    )

    return jsonify({
        "token": token,
        "user": {
            "id": str(user["_id"]),
            "email": user["email"],
            "full_name": user["full_name"],
            "role": user["role"],
            "org_id": user["org_id"],
        },
    })


# ──────────────────────────────────────────────
# Organizations (admin only)
# ──────────────────────────────────────────────


@dashboard.route("/organizations", methods=["GET"])
@jwt_required
def list_organizations():
    db = MongoDB.get_db()
    orgs = []
    for org in db.organizations.find({}):
        org["_id"] = str(org["_id"])
        orgs.append(org)
    return jsonify(orgs)


@dashboard.route("/organizations", methods=["POST"])
@admin_required
def create_organization():
    data = request.get_json(silent=True) or {}
    try:
        org_data = OrganizationCreate(**data)
    except Exception as e:
        return jsonify({"error": str(e)}), 400

    db = MongoDB.get_db()

    # Check slug uniqueness
    existing = db.organizations.find_one({"org_slug": org_data.org_slug})
    if existing:
        return jsonify({"error": "Organization slug already exists"}), 409

    doc = build_organization_doc(org_data)
    result = db.organizations.insert_one(doc)
    doc["_id"] = str(result.inserted_id)

    return jsonify(doc), 201


# ──────────────────────────────────────────────
# Users within an org
# ──────────────────────────────────────────────


@dashboard.route("/users", methods=["GET"])
@jwt_required
def list_users():
    db = MongoDB.get_db()
    users = []
    for user in db.users.find({"org_id": g.org_id}):
        user["_id"] = str(user["_id"])
        user.pop("password_hash", None)
        user.pop("mfa_secret", None)
        users.append(user)
    return jsonify(users)


@dashboard.route("/users", methods=["POST"])
@admin_required
def create_user():
    data = request.get_json(silent=True) or {}
    try:
        user_data = UserCreate(**data)
    except Exception as e:
        return jsonify({"error": str(e)}), 400

    db = MongoDB.get_db()

    # Check email uniqueness within org
    existing = db.users.find_one({"org_id": g.org_id, "email": user_data.email})
    if existing:
        return jsonify({"error": "User with this email already exists in org"}), 409

    pwd_hash = hash_password(user_data.password)
    doc = build_user_doc(user_data, g.org_id, pwd_hash)
    result = db.users.insert_one(doc)
    doc["_id"] = str(result.inserted_id)
    doc.pop("password_hash", None)
    doc.pop("mfa_secret", None)

    return jsonify(doc), 201


# ──────────────────────────────────────────────
# Sessions
# ──────────────────────────────────────────────


@dashboard.route("/sessions", methods=["GET"])
@jwt_required
def list_sessions():
    db = MongoDB.get_db()
    status = request.args.get("status")
    limit = min(int(request.args.get("limit", 50)), 200)
    skip = int(request.args.get("skip", 0))

    query = {"org_id": g.org_id}
    if status:
        query["status"] = status

    sessions = []
    for sess in (
        db.sessions.find(query)
        .sort("started_at", -1)
        .skip(skip)
        .limit(limit)
    ):
        sess["_id"] = str(sess["_id"])
        sessions.append(sess)

    total = db.sessions.count_documents(query)

    return jsonify({"sessions": sessions, "total": total, "skip": skip, "limit": limit})


@dashboard.route("/sessions/active", methods=["GET"])
@jwt_required
def active_sessions():
    """Return currently active sessions (polled by dashboard)."""
    db = MongoDB.get_db()
    five_min_ago = datetime.now(timezone.utc)
    # Sessions started within last 5 minutes and still active
    recent = db.sessions.find({
        "org_id": g.org_id,
        "status": "active",
    }).sort("started_at", -1).limit(50)

    sessions = []
    for s in recent:
        s["_id"] = str(s["_id"])
        sessions.append(s)

    return jsonify(sessions)


# ──────────────────────────────────────────────
# Keystroke logs (dashboard queries)
# ──────────────────────────────────────────────


@dashboard.route("/logs", methods=["GET"])
@jwt_required
def query_logs():
    """Query keystroke logs with pagination and filters."""
    db = MongoDB.get_db()
    session_id = request.args.get("session_id")
    limit = min(int(request.args.get("limit", 100)), 1000)
    skip = int(request.args.get("skip", 0))

    query = {"org_id": g.org_id}
    if session_id:
        query["session_id"] = session_id

    logs = []
    for log in (
        db.keystroke_logs.find(query)
        .sort("captured_at", -1)
        .skip(skip)
        .limit(limit)
    ):
        log["_id"] = str(log["_id"])
        logs.append(log)

    total = db.keystroke_logs.count_documents(query)

    return jsonify({"logs": logs, "total": total})


# ──────────────────────────────────────────────
# Alert Rules
# ──────────────────────────────────────────────


@dashboard.route("/alert-rules", methods=["GET"])
@jwt_required
def list_alert_rules():
    db = MongoDB.get_db()
    rules = []
    for rule in db.alert_rules.find({"org_id": g.org_id}):
        rule["_id"] = str(rule["_id"])
        rules.append(rule)
    return jsonify(rules)


@dashboard.route("/alert-rules", methods=["POST"])
@admin_required
def create_alert_rule():
    data = request.get_json(silent=True) or {}
    try:
        rule_data = AlertRuleCreate(**data)
    except Exception as e:
        return jsonify({"error": str(e)}), 400

    db = MongoDB.get_db()
    doc = rule_data.model_dump()
    doc["org_id"] = g.org_id
    doc["created_at"] = datetime.now(timezone.utc)
    doc["triggered_count"] = 0

    result = db.alert_rules.insert_one(doc)
    doc["_id"] = str(result.inserted_id)

    return jsonify(doc), 201


@dashboard.route("/alert-rules/<rule_id>", methods=["PUT", "DELETE"])
@admin_required
def manage_alert_rule(rule_id):
    from bson.objectid import ObjectId

    db = MongoDB.get_db()

    if request.method == "DELETE":
        result = db.alert_rules.delete_one({
            "_id": ObjectId(rule_id),
            "org_id": g.org_id,
        })
        if result.deleted_count == 0:
            return jsonify({"error": "Rule not found"}), 404
        return jsonify({"status": "deleted"}), 200

    # PUT — update
    data = request.get_json(silent=True) or {}
    allowed_fields = {"rule_name", "keyword_pattern", "min_wpm", "max_idle_seconds", "enabled"}
    update = {k: v for k, v in data.items() if k in allowed_fields}
    update["updated_at"] = datetime.now(timezone.utc)

    result = db.alert_rules.update_one(
        {"_id": ObjectId(rule_id), "org_id": g.org_id},
        {"$set": update},
    )
    if result.matched_count == 0:
        return jsonify({"error": "Rule not found"}), 404

    rule = db.alert_rules.find_one({"_id": ObjectId(rule_id)})
    rule["_id"] = str(rule["_id"])
    return jsonify(rule)