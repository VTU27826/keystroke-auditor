import requests
try:
    r = requests.get("https://www.google.com")
    print(f"Status: {r.status_code}")
    print("Success!")
except Exception as e:
    print(f"Failed: {e}")
