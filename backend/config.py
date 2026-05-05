"""
Configuration module — MongoDB client singleton and app config.
"""
import os
import logging
import certifi
from dotenv import load_dotenv
from pymongo import MongoClient
from pymongo.server_api import ServerApi
from pymongo.errors import ConnectionFailure, ServerSelectionTimeoutError

load_dotenv()

logger = logging.getLogger(__name__)


class Config:
    """Central config loaded from environment."""

    SECRET_KEY = os.getenv("SECRET_KEY", "dev-secret")
    JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY", "dev-jwt-secret")

    MONGO_URI = os.getenv(
        "MONGO_URI",
        "mongodb+srv://vtech7897_db_user:Sai%40%40%23%23123"
        "@cluster0.reap8ru.mongodb.net/keystroke_auditor"
        "?retryWrites=true&w=majority&appName=Cluster0",
    )
    MONGO_DB_NAME = "keystroke_auditor"

    DEFAULT_OWNER_EMAIL = os.getenv("DEFAULT_OWNER_EMAIL", "owner@company.com")
    SENDER_EMAIL = os.getenv("SENDER_EMAIL", "noreply@keystrokeauditor.com")
    SMTP_SERVER = os.getenv("SMTP_SERVER", "smtp.sendgrid.net")
    SMTP_PORT = int(os.getenv("SMTP_PORT", 587))
    SMTP_USER = os.getenv("SMTP_USER", "")
    SMTP_PASS = os.getenv("SMTP_PASS", "")

    AWS_ACCESS_KEY_ID = os.getenv("AWS_ACCESS_KEY_ID", "")
    AWS_SECRET_ACCESS_KEY = os.getenv("AWS_SECRET_ACCESS_KEY", "")
    AWS_REGION = os.getenv("AWS_REGION", "us-east-1")
    S3_BUCKET_PREFIX = os.getenv("S3_BUCKET_PREFIX", "ka-logs")

    ENCRYPTION_KEY = bytes.fromhex(
        os.getenv("ENCRYPTION_KEY", "0" * 64)
    )

    EMAIL_INTERVAL_MINUTES = int(os.getenv("EMAIL_INTERVAL_MINUTES", 15))

    HOST = os.getenv("HOST", "0.0.0.0")
    PORT = int(os.getenv("PORT", 5000))
    FLASK_DEBUG = os.getenv("FLASK_DEBUG", "0") == "1"


# ----------------------------------------------------------------
# MongoDB Client Singleton
# ----------------------------------------------------------------
class MongoDB:
    """Thin wrapper around MongoClient with connection validation."""

    _client: MongoClient | None = None
    _db = None

    @classmethod
    def connect(cls, uri: str, db_name: str):
        """Initialize the client and verify connectivity."""
        if cls._client is not None:
            return cls._db

        cls._client = MongoClient(
            uri,
            maxPoolSize=50,
            serverSelectionTimeoutMS=5000,
            connectTimeoutMS=10000,
            socketTimeoutMS=30000,
            retryWrites=True,
            retryReads=True,
            tlsAllowInvalidCertificates=True,
        )

        # Ping to confirm connection
        try:
            cls._client.admin.command("ping")
            logger.info("Connected to MongoDB Atlas cluster")
        except (ConnectionFailure, ServerSelectionTimeoutError) as exc:
            logger.critical("MongoDB connection failed: %s", exc)
            raise SystemExit(1) from exc

        cls._db = cls._client[db_name]

        # Ensure indexes (run once at startup)
        cls._ensure_indexes()

        return cls._db

    @classmethod
    def get_db(cls):
        """Return the database handle (must call connect() first)."""
        if cls._db is None:
            raise RuntimeError("MongoDB not connected. Call MongoDB.connect() first.")
        return cls._db

    @classmethod
    def close(cls):
        """Gracefully close the connection."""
        if cls._client:
            cls._client.close()
            cls._client = None
            cls._db = None
            logger.info("MongoDB connection closed.")

    @classmethod
    def _ensure_indexes(cls):
        """Create TTL indexes, unique indexes, and compound indexes."""
        db = cls._db

        # --- organizations ---
        db.organizations.create_index("org_slug", unique=True)
        db.organizations.create_index("owner_email")

        # --- users ---
        db.users.create_index("email", unique=True)
        db.users.create_index([("org_id", 1), ("email", 1)], unique=True)

        # --- api_keys ---
        db.api_keys.create_index("key_hash", unique=True)
        db.api_keys.create_index([("org_id", 1), ("active", 1)])

        # --- sessions ---
        db.sessions.create_index([("org_id", 1), ("status", 1)])
        db.sessions.create_index([("agent_id", 1), ("started_at", -1)])

        # --- keystroke_logs ---
        # TTL index: auto-delete documents after 90 days
        db.keystroke_logs.create_index(
            "captured_at", expireAfterSeconds=90 * 24 * 3600
        )
        db.keystroke_logs.create_index([("org_id", 1), ("session_id", 1)])
        db.keystroke_logs.create_index([("session_id", 1), ("captured_at", 1)])

        # --- alert_rules ---
        db.alert_rules.create_index([("org_id", 1), ("rule_name", 1)], unique=True)

        logger.info("MongoDB indexes ensured")