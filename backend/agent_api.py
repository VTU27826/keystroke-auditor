"""
Agent-facing API endpoints — API-key authenticated.
Agents send keystroke batches and manage sessions here.
"""
import logging
from datetime import datetime, timezone

from flask import Blueprint, request, jsonify, g

from config import MongoDB
from auth import api_key_required
from models import SessionStart, KeystrokeBatch, build_session_doc, build_keystroke_doc

logger = logging.getLogger(__name__)

agent = Blueprint("agent", __name__, url_prefix="/api/agent")


# ──────────────────────────────────────────────
# Session lifecycle
# ──────────────────────────────────────────────


@agent.route("/session/start", methods=["POST"])
@api_key_required
def start_session():
    """Agent announces a new monitoring session."""
    logger.info("Received session start request")
    data = request.get_json(silent=True) or {}
    logger.info("Session data: %s", data)
    try:
        session_data = SessionStart(**data)
    except Exception as e:
        logger.error("Validation error in start_session: %s", e)
        return jsonify({"error": str(e)}), 400

    db = MongoDB.get_db()
    doc = build_session_doc(session_data, g.org_id, g.api_key_id)
    result = db.sessions.insert_one(doc)
    doc["_id"] = str(result.inserted_id)

    logger.info(
        "Session started: agent=%s host=%s org=%s",
        session_data.agent_id,
        session_data.hostname,
        g.org_id,
    )

    return jsonify({
        "session_id": doc["_id"],
        "started_at": doc["started_at"].isoformat(),
        "status": "active",
    }), 201


@agent.route("/session/<session_id>/heartbeat", methods=["POST"])
@api_key_required
def session_heartbeat(session_id):
    """Keep session alive. Dashboard uses this to detect active agents."""
    from bson.objectid import ObjectId

    db = MongoDB.get_db()
    result = db.sessions.update_one(
        {"_id": ObjectId(session_id), "org_id": g.org_id, "status": "active"},
        {"$set": {"last_heartbeat": datetime.now(timezone.utc)}},
    )
    if result.matched_count == 0:
        return jsonify({"error": "Session not found or already stopped"}), 404

    return jsonify({"status": "ok"})


@agent.route("/session/<session_id>/stop", methods=["POST"])
@api_key_required
def stop_session(session_id):
    """Agent signals end of monitoring session."""
    from bson.objectid import ObjectId

    db = MongoDB.get_db()
    now = datetime.now(timezone.utc)

    # Get current keystroke count
    session = db.sessions.find_one({"_id": ObjectId(session_id), "org_id": g.org_id})
    if session is None:
        return jsonify({"error": "Session not found"}), 404

    if session["status"] == "stopped":
        return jsonify({"error": "Session already stopped"}), 400

    total_strokes = db.keystroke_logs.count_documents({
        "session_id": session_id,
        "org_id": g.org_id,
    })

    db.sessions.update_one(
        {"_id": ObjectId(session_id)},
        {
            "$set": {
                "status": "stopped",
                "stopped_at": now,
                "keystroke_count": total_strokes,
            }
        },
    )

    duration = (now - session["started_at"]).total_seconds()

    logger.info(
        "Session stopped: %s | duration=%.0fs strokes=%d",
        session_id, duration, total_strokes,
    )

    return jsonify({
        "session_id": session_id,
        "stopped_at": now.isoformat(),
        "keystroke_count": total_strokes,
        "duration_seconds": duration,
    })


# ──────────────────────────────────────────────
# Keystroke ingestion
# ──────────────────────────────────────────────


@agent.route("/logs", methods=["POST"])
@api_key_required
def ingest_logs():
    """Receive a batch of keystrokes from the agent."""
    data = request.get_json(silent=True) or {}
    try:
        batch = KeystrokeBatch(**data)
    except Exception as e:
        return jsonify({"error": str(e)}), 400

    # Verify session belongs to this org
    from bson.objectid import ObjectId

    db = MongoDB.get_db()
    session = db.sessions.find_one({
        "_id": ObjectId(batch.session_id),
        "org_id": g.org_id,
        "status": "active",
    })
    if session is None:
        return jsonify({"error": "Session not found or inactive"}), 404

    # Build documents
    stroke_docs = [
        build_keystroke_doc(g.org_id, batch.session_id, s)
        for s in batch.strokes
    ]

    # Bulk insert
    result = db.keystroke_logs.insert_many(stroke_docs, ordered=False)

    # Update session keystroke count (approximate — atomic inc)
    db.sessions.update_one(
        {"_id": ObjectId(batch.session_id)},
        {"$inc": {"keystroke_count": len(stroke_docs)}},
    )

    # Check alert rules asynchronously (synchronous for MVP)
    _check_alert_rules(db, g.org_id, batch.session_id, batch.strokes)

    logger.debug(
        "Ingested %d strokes for session=%s org=%s",
        len(stroke_docs), batch.session_id, g.org_id,
    )

    return jsonify({
        "ingested": len(stroke_docs),
        "session_id": batch.session_id,
    }), 201


def _check_alert_rules(db, org_id: str, session_id: str, strokes: list[dict]):
    """
    Check incoming strokes against active alert rules.
    This is a simple synchronous check — can be moved to a background queue later.
    """
    from bson.objectid import ObjectId
    import re

    rules = db.alert_rules.find({"org_id": org_id, "enabled": True})
    combined_text = " ".join(s.get("key", "") for s in strokes).lower()

    for rule in rules:
        triggered = False
        reason = ""

        # Keyword pattern match
        if rule.get("keyword_pattern") and not triggered:
            pattern = rule["keyword_pattern"].lower()
            if re.search(pattern, combined_text):
                triggered = True
                reason = f"Keyword pattern matched: '{rule['keyword_pattern']}'"

        if triggered:
            logger.info("Alert rule '%s' triggered for session=%s", rule["rule_name"], session_id)

            # Update triggered count
            db.alert_rules.update_one(
                {"_id": rule["_id"]},
                {"$inc": {"triggered_count": 1}},
            )

            # Log alert event
            db.alert_events.insert_one({
                "org_id": org_id,
                "rule_id": str(rule["_id"]),
                "rule_name": rule["rule_name"],
                "session_id": session_id,
                "reason": reason,
                "triggered_at": datetime.now(timezone.utc),
                "acknowledged": False,
            })