
import hashlib
import secrets
from datetime import datetime, timezone, timedelta
from config import MongoDB, Config

def generate_api_key():
    raw_key = "ka_" + secrets.token_hex(32)
    key_hash = hashlib.sha256(raw_key.encode("utf-8")).hexdigest()
    return raw_key, key_hash

def create_key_for_user():
    MongoDB.connect(Config.MONGO_URI, Config.MONGO_DB_NAME)
    db = MongoDB.get_db()
    
    # 1. Get the organization
    org = db.organizations.find_one({"name": "Default Organization"})
    if not org:
        print("Organization not found. Run create_user.py first.")
        return

    # 2. Generate key
    raw_key, key_hash = generate_api_key()
    
    # 3. Store in DB
    key_doc = {
        "org_id": str(org["_id"]),
        "key_hash": key_hash,
        "name": "Initial Agent Key",
        "active": True,
        "created_at": datetime.now(timezone.utc),
        "expires_at": datetime.now(timezone.utc) + timedelta(days=365),
        "permissions": ["log_keystrokes"]
    }
    
    db.api_keys.insert_one(key_doc)
    print("--------------------------------------------------")
    print("SUCCESS: API Key created for 'Default Organization'")
    print(f"RAW API KEY: {raw_key}")
    print("--------------------------------------------------")
    print("COPY THIS KEY into your agent_config.json")

if __name__ == "__main__":
    create_key_for_user()
