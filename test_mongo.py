import os
from pymongo import MongoClient
from dotenv import load_dotenv
import ssl

load_dotenv("backend/.env")

uri = os.getenv("MONGO_URI")
print(f"Connecting to: {uri}")

import certifi
ca = certifi.where()

try:
    client = MongoClient(
        uri,
        serverSelectionTimeoutMS=5000,
        tlsCAFile=ca
    )
    print("Ping...")
    client.admin.command('ping')
    print("Success!")
except Exception as e:
    print(f"Failed: {e}")
