"""
cascade_model.py
Calculates the 'Cascade Debt' or R0 contagion score for nodes
in the supply chain network.

A node with high Cascade Debt is one that serves as a critical
bottleneck—if a disruption hits this node, the delays will quickly
propagate to many other nodes. High centrality + high utilization.
"""

import networkx as nx

from backend.graph.supply_graph import SupplyChainGraph

def calculate_cascade_debt(scg: SupplyChainGraph) -> list[dict]:
    """
    Returns a sorted list of nodes and their calculated contagion score.
    Score is based on:
      1. Network Centrality (Betweenness)
      2. Load ratio (current_load / capacity)
      3. Processing overhead (processing_time_hrs)
    """
    if scg.graph.number_of_nodes() == 0:
        return []

    # Calculate betweenness centrality for the directed graph
    # Weight it by base_transit_time_hrs if possible, but unweighted is fine for basic R0
    centrality = nx.betweenness_centrality(scg.graph)
    
    results = []
    
    for nid, attrs in scg.graph.nodes(data=True):
        bc = centrality.get(nid, 0.0)
        
        capacity = attrs.get("capacity", 1)
        # Avoid division by zero
        capacity = capacity if capacity > 0 else 1
        
        load = attrs.get("current_load", 0)
        processing_time = attrs.get("processing_time_hrs", 0)
        
        utilization = load / capacity
        
        # Heuristic calculation for Cascade Contagion (R0)
        # bc is usually between 0.0 and 1.0. Maximize its impact.
        # utilization is between 0.0 and 1.0+
        r0_score = (bc * 50) + (utilization * 30) + (processing_time * 0.5)
        
        # Add risk level multiplier
        risk_str = attrs.get("risk_level", "low").lower()
        if risk_str == "high":
            r0_score *= 1.5
        elif risk_str == "medium":
            r0_score *= 1.2
            
        results.append({
            "node_id": nid,
            "node_name": attrs.get("name", "Unknown"),
            "type": attrs.get("type", "unknown"),
            "utilization_pct": min(100, round(utilization * 100)),
            "centrality": round(bc, 3),
            "cascade_debt": round(r0_score, 1)
        })
        
    # Sort by highest cascade debt first
    results.sort(key=lambda x: x["cascade_debt"], reverse=True)
    return results

if __name__ == "__main__":
    scg = SupplyChainGraph()
    debt_rankings = calculate_cascade_debt(scg)
    print("\n--- CASCADE DEBT RANKINGS (Top 5) ---")
    for r in debt_rankings[:5]:
        print(f"[{r['cascade_debt']:>5.1f}] {r['node_id']} ({r['node_name']}) - Util: {r['utilization_pct']}%  Centrality: {r['centrality']}")
