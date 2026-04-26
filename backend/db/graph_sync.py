import networkx as nx
from .database import db

def rebuild_graph_from_db():
    """
    Reads nodes and routes from MongoDB and rebuilds a NetworkX DiGraph.
    Returns the created graph object.
    """
    # Initialize a directed graph
    G = nx.DiGraph()

    # 1. Fetch nodes from DB
    # Using list conversion to ensure we have all data
    nodes = list(db.nodes.find({}, {"_id": 0}))
    for node in nodes:
        node_id = node.get("id")
        if node_id:
            # Add node with all its attributes (name, type, location, etc.)
            G.add_node(node_id, **node)

    # 2. Fetch routes from DB
    routes = list(db.routes.find({}, {"_id": 0}))
    for route in routes:
        u = route.get("from_node")
        v = route.get("to_node")
        if u and v:
            # Add edge with all its attributes (distance, cost, risk_factor, etc.)
            G.add_edge(u, v, **route)

    print(f"Graph rebuilt successfully: {G.number_of_nodes()} nodes, {G.number_of_edges()} edges.")
    return G

if __name__ == "__main__":
    # Test block to verify graph rebuilding independently
    try:
        graph = rebuild_graph_from_db()
        print("\n--- Graph Nodes Data ---")
        for node, data in list(graph.nodes(data=True))[:5]: # Show first 5 for brevity
            print(f"Node {node}: {data}")
            
        print("\n--- Graph Edges Data ---")
        for u, v, data in list(graph.edges(data=True))[:5]: # Show first 5 for brevity
            print(f"Edge {u}->{v}: {data}")
    except Exception as e:
        print(f"Error during graph rebuild test: {e}")
