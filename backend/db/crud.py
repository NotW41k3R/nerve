import json
import os
from .database import db

def insert_nodes(nodes_data):
    """Insert multiple nodes into the nodes collection."""
    if nodes_data:
        db.nodes.insert_many(nodes_data)

def insert_routes(routes_data):
    """Insert multiple routes into the routes collection."""
    if routes_data:
        db.routes.insert_many(routes_data)

def insert_shipments(shipments_data):
    """Insert multiple shipments into the shipments collection."""
    if shipments_data:
        # Map 'id' to 'shipment_id' if needed, but for simplicity we can just insert as is
        # or follow the model field name 'shipment_id'
        for shipment in shipments_data:
            if 'id' in shipment and 'shipment_id' not in shipment:
                shipment['shipment_id'] = shipment.pop('id')
        db.shipments.insert_many(shipments_data)

def get_all_nodes():
    """Retrieve all nodes from the nodes collection."""
    return list(db.nodes.find({}, {"_id": 0}))

def get_all_shipments():
    """Retrieve all shipments from the shipments collection."""
    return list(db.shipments.find({}, {"_id": 0}))

def load_mock_data():
    """Read mock_data.json and insert data into MongoDB."""
    # Construct path to mock_data.json (assuming it's in the backend folder)
    base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    mock_data_path = os.path.join(base_dir, 'mock_data.json')
    
    if not os.path.exists(mock_data_path):
        print(f"Error: {mock_data_path} not found.")
        return

    with open(mock_data_path, 'r') as f:
        data = json.load(f)

    # Clear existing data for a fresh start (optional, but good for testing)
    db.nodes.delete_many({})
    db.routes.delete_many({})
    db.shipments.delete_many({})

    # Insert data
    if 'nodes' in data:
        insert_nodes(data['nodes'])
        print(f"Inserted {len(data['nodes'])} nodes.")
    
    if 'routes' in data:
        insert_routes(data['routes'])
        print(f"Inserted {len(data['routes'])} routes.")
        
    if 'shipments' in data:
        insert_shipments(data['shipments'])
        print(f"Inserted {len(data['shipments'])} shipments.")

if __name__ == "__main__":
    load_mock_data()
