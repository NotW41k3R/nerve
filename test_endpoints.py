import requests
import json
import sys

BASE_URL = "http://localhost:8000"
errors = []

def test(name, method, url, data=None):
    print(f"Testing {name}...", end=" ")
    try:
        if method == "GET":
            r = requests.get(f"{BASE_URL}{url}", timeout=10)
        else:
            r = requests.post(f"{BASE_URL}{url}", json=data, timeout=30)
            
        if r.status_code >= 400:
            print("FAILED")
            err = f"[{method} {url}] returned {r.status_code}: {r.text}"
            errors.append(err)
            print("  " + err)
            return None
        print("OK")
        return r.json()
    except Exception as e:
        print("FAILED")
        err = f"[{method} {url}] EXCEPTION: {e}"
        errors.append(err)
        print("  " + err)
        return None

# 1. Root
test("Root", "GET", "/")

# 2. Network
net = test("Network", "GET", "/api/network")
if net:
    print(f"  Nodes: {len(net.get('nodes', []))}")
    
# 3. Shipments
ships = test("Shipments", "GET", "/api/shipments")
shipment_id = None
if ships and ships.get("shipments"):
    shipment_id = ships["shipments"][0].get("id")

# 4. Shipment Detail
if shipment_id:
    test("Shipment Detail", "GET", f"/api/shipments/{shipment_id}/detail")

# 5. Nodes summary
test("Nodes Summary", "GET", "/api/nodes/summary")

# 6. Scan
test("Scan Endpoint", "POST", "/api/scan")

# 7. Book Shipment
book_data = {
    "origin": "N01",
    "destination": "N10",
    "cargo_type": "electronics",
    "priority": "high",
    "weight_kg": 5000.0
}
book = test("Book Shipment", "POST", "/api/shipments/book", data=book_data)

# 8. Admin Logs
test("Admin Logs", "GET", "/api/admin/logs")

print("\n--- Summary ---")
if errors:
    print("Found issues:")
    for e in errors:
        print(e)
    sys.exit(1)
else:
    print("All basic REST tests passed.")
    sys.exit(0)
