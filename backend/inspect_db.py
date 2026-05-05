
from config import MongoDB, Config
import json
from bson import json_util

def inspect():
    MongoDB.connect(Config.MONGO_URI, Config.MONGO_DB_NAME)
    db = MongoDB.get_db()
    
    key = db.api_keys.find_one({"name": "Initial Agent Key"})
    print("API KEY DOC:")
    print(json.dumps(key, indent=2, default=json_util.default))
    
    org = db.organizations.find_one({"name": "Default Organization"})
    print("\nORG DOC:")
    print(json.dumps(org, indent=2, default=json_util.default))

if __name__ == "__main__":
    inspect()
