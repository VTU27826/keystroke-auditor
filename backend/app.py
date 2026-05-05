#!/usr/bin/env python3
"""
Keystroke Auditor — SaaS Backend (MongoDB Atlas)
=================================================
Main entry point. Initializes Flask, MongoDB, schedulers, and registers
all API blueprints.
"""
import logging
import sys
from contextlib import suppress

from flask import Flask, jsonify
from flask_cors import CORS

from config import Config, MongoDB
from dashboard_api import dashboard
from agent_api import agent

# ──────────────────────────────────────────────
# Logging setup
# ──────────────────────────────────────────────

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
    stream=sys.stdout,
)
logger = logging.getLogger(__name__)


# ──────────────────────────────────────────────
# Flask app factory
# ──────────────────────────────────────────────

def create_app() -> Flask:
    app = Flask(__name__)
    app.config.from_object(Config)

    # CORS — allow dashboard and agents
    CORS(app, resources={r"/api/*": {"origins": "*"}})

    # Register blueprints
    app.register_blueprint(dashboard)
    app.register_blueprint(agent)

    # Health check
    @app.route("/health")
    def health():
        return jsonify({"status": "ok", "database": "mongodb", "timestamp": __import__("datetime").datetime.now().isoformat()})

    # Global error handler
    @app.errorhandler(500)
    def internal_error(exc):
        logger.exception("Internal server error")
        return jsonify({"error": "Internal server error"}), 500

    return app


# ──────────────────────────────────────────────
# Scheduler setup (background email worker)
# ──────────────────────────────────────────────

def start_scheduler(app: Flask):
    """Initialize APScheduler for periodic email digest."""
    from apscheduler.schedulers.background import BackgroundScheduler
    from apscheduler.triggers.interval import IntervalTrigger

    scheduler = BackgroundScheduler(daemon=True)

    # Import here to avoid circular import
    from email_worker import run_digest_cycle

    scheduler.add_job(
        func=run_digest_cycle,
        trigger=IntervalTrigger(minutes=Config.EMAIL_INTERVAL_MINUTES),
        id="keystroke_digest",
        name="Send keystroke digest emails",
        replace_existing=True,
        misfire_grace_time=60,
    )

    scheduler.start()
    logger.info(
        "Scheduler started — digest every %d minutes",
        Config.EMAIL_INTERVAL_MINUTES,
    )
    return scheduler


# ──────────────────────────────────────────────
# Main
# ──────────────────────────────────────────────

if __name__ == "__main__":
    # 1. Try to connect to MongoDB Atlas (optional for startup)
    logger.info("Connecting to MongoDB Atlas...")
    try:
        MongoDB.connect(Config.MONGO_URI, Config.MONGO_DB_NAME)
        db_connected = True
    except SystemExit:
        logger.warning("MongoDB connection failed - starting without database")
        db_connected = False

    # 2. Create Flask app
    app = create_app()

    # 3. Start background scheduler (only if DB connected)
    if db_connected:
        scheduler = start_scheduler(app)
    else:
        scheduler = None
        logger.warning("Scheduler not started - database not available")

    # 4. Run app
    try:
        logger.info(
            "Keystroke Auditor API starting on %s:%s",
            Config.HOST, Config.PORT,
        )
        app.run(
            host=Config.HOST,
            port=Config.PORT,
            debug=Config.FLASK_DEBUG,
            use_reloader=False,  # Don't reload with scheduler running
        )
    except KeyboardInterrupt:
        logger.info("Shutting down...")
    finally:
        if scheduler:
            with suppress(Exception):
                scheduler.shutdown(wait=False)
        if db_connected:
            MongoDB.close()
        logger.info("Goodbye.")