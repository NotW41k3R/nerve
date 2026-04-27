import json
import os
from pathlib import Path
from datetime import datetime
from dotenv import load_dotenv

# Load environment variables
_env_path = Path(__file__).resolve().parent / ".env"
if _env_path.exists():
    load_dotenv(_env_path)

from backend.database import get_sync_db

def migrate_data():
    db = get_sync_db()
    
    # Path to mock_data.json
    data_path = Path(__file__).resolve().parent / "mock_data.json"
    
    if not data_path.exists():
        print(f"Error: {data_path} not found.")
        return

    with open(data_path, "r", encoding="utf-8") as f:
        data = json.load(f)

    def parse_dt(dt_str):
        if not dt_str:
            return None
        return datetime.fromisoformat(dt_str.replace("Z", "+00:00"))

    # 1. Migrate Nodes
    print("Migrating nodes...")
    db.nodes.delete_many({}) # Clear for clean migration
    nodes_to_insert = []
    for n in data["nodes"]:
        nodes_to_insert.append({
            "_id": n["id"],
            "name": n["name"],
            "type": n["type"],
            "lat": n["location"]["lat"],
            "lng": n["location"]["lng"],
            "capacity": n["capacity"],
            "current_load": n["current_load"],
            "status": n["status"],
            "risk_level": n["risk_level"]
        })
    if nodes_to_insert:
        db.nodes.insert_many(nodes_to_insert)

    # 2. Migrate Routes
    print("Migrating routes...")
    db.routes.delete_many({})
    routes_to_insert = []
    for r in data["routes"]:
        routes_to_insert.append({
            "_id": r["id"],
            "from_node": r["from_node"],
            "to_node": r["to_node"],
            "transport_mode": r["transport_mode"],
            "distance_km": r["distance_km"],
            "base_transit_time_hrs": r["base_transit_time_hrs"],
            "cost_per_unit": r["cost_per_unit"],
            "risk_factor": r["risk_factor"]
        })
    if routes_to_insert:
        db.routes.insert_many(routes_to_insert)

    # 3. Migrate Shipments
    print("Migrating shipments...")
    db.shipments.delete_many({})
    shipments_to_insert = []
    for s in data["shipments"]:
        shipments_to_insert.append({
            "_id": s["id"],
            "origin": s["origin"],
            "destination": s["destination"],
            "current_node": s["current_node"],
            "status": s["status"],
            "priority": s["priority"],
            "cargo_type": s["cargo_type"],
            "weight_kg": s["weight_kg"],
            "planned_route": s["planned_route"],
            "route_taken": s["route_taken"],
            "estimated_arrival": parse_dt(s.get("estimated_arrival")),
            "departure_time": parse_dt(s.get("departure_time")),
            "disruptions": s.get("disruptions", [])
        })
    if shipments_to_insert:
        db.shipments.insert_many(shipments_to_insert)

    # 4. Create a default admin user
    print("Creating admin user...")
    db.users.update_one(
        {"_id": "admin"},
        {"$set": {
            "_id": "admin",
            "password_hash": "admin123", # In production, use bcrypt hash
            "role": "ADMIN",
            "created_at": datetime.utcnow()
        }},
        upsert=True
    )

    # 5. Create Indexes
    print("Creating indexes...")
    db.users.create_index("username", unique=True)
    db.routes.create_index("from_node")
    db.routes.create_index("to_node")

    print("MongoDB Migration complete.")

if __name__ == "__main__":
    migrate_data()
