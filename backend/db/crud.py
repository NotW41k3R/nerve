import json
import os
from .database import db

def insert_nodes(nodes_data):
    """Insert multiple nodes into the nodes collection and rebuild the graph."""
    if nodes_data:
        db.nodes.insert_many(nodes_data)
        # Import inside function to avoid circular dependencies
        from .graph_sync import rebuild_graph_from_db
        rebuild_graph_from_db()

def insert_routes(routes_data):
    """Insert multiple routes into the routes collection and rebuild the graph."""
    if routes_data:
        db.routes.insert_many(routes_data)
        # Import inside function to avoid circular dependencies
        from .graph_sync import rebuild_graph_from_db
        rebuild_graph_from_db()

def insert_shipments(shipments_data):
    """Insert multiple shipments into the shipments collection."""
    if shipments_data:
        # Standardizing shipment_id field from mock data 'id'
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
    """Read mock_data.json and insert data into MongoDB collections."""
    # Resolve the path to mock_data.json
    base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    mock_data_path = os.path.join(base_dir, 'mock_data.json')
    
    if not os.path.exists(mock_data_path):
        print(f"Error: {mock_data_path} not found.")
        return

    with open(mock_data_path, 'r') as f:
        data = json.load(f)

    # Clear existing collections for a fresh load
    db.nodes.delete_many({})
    db.routes.delete_many({})
    db.shipments.delete_many({})

    # Insert data and trigger graph rebuilds
    if 'nodes' in data:
        insert_nodes(data['nodes'])
        print(f"Loaded {len(data['nodes'])} nodes into MongoDB.")
    
    if 'routes' in data:
        insert_routes(data['routes'])
        print(f"Loaded {len(data['routes'])} routes into MongoDB.")
        
    if 'shipments' in data:
        insert_shipments(data['shipments'])
        print(f"Loaded {len(data['shipments'])} shipments into MongoDB.")

if __name__ == "__main__":
    # Running load_mock_data will populate DB and trigger graph rebuilds
    load_mock_data()
