
import requests
import json

def test_start():
    url = "http://localhost:5000/api/agent/session/start"
    headers = {
        "X-API-Key": "ka_371ad96b4b71004fab8d9bde34a2e399e058ea6c710ac7fa1444a7f936236689",
        "Content-Type": "application/json"
    }
    payload = {
        "agent_id": "test-agent",
        "hostname": "test-host",
        "os_platform": "test-os"
    }
    
    try:
        resp = requests.post(url, json=payload, headers=headers)
        print(f"STATUS: {resp.status_code}")
        print(f"RESPONSE: {resp.text}")
    except Exception as e:
        print(f"ERROR: {e}")

if __name__ == "__main__":
    test_start()
