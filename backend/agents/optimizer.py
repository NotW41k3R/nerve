"""
optimizer.py
The Optimizer agent computes alternate routes dynamically using a Cost-Time-Risk Tradeoff.
"""

import networkx as nx
from backend.graph.supply_graph import SupplyChainGraph
from backend.ml.anomaly import DisruptionAlert

class OptimizerAgent:
    def __init__(self):
        pass

    def _build_dynamic_cost_graph(self, scg: SupplyChainGraph, shipment: dict, alerts: list[DisruptionAlert]) -> nx.DiGraph:
        """
        Creates a copy of the graph with dynamic edge 'weight' based on shipment priority
        and current weather anomalies.
        """
        # Create a dictionary of penalities
        penalties = {}
        for a in alerts:
            penalties[a.node_id] = a.estimated_delay_hrs

        G = scg.graph.copy()
        
        # Determine weight scale
        priority = shipment.get("priority", "low").lower()
        if priority == "critical":
            w_time = 0.9
            w_cost = 0.1
        elif priority == "high":
            w_time = 0.7
            w_cost = 0.3
        else:
            w_time = 0.2
            w_cost = 0.8
            
        # Standardize max values roughly to normalize the function
        # typically base_time is 10-100, cost is 100-2000
        MAX_TIME = 100.0  
        MAX_COST = 2000.0 

        for u, v, attrs in G.edges(data=True):
            base_time = attrs.get("base_transit_time_hrs", 10)
            base_cost = attrs.get("cost_per_unit", 100)
            
            # If the destination node of this edge is disrupted, heavily penalize the time
            node_penalty = penalties.get(v, 0.0)
            effective_time = base_time + node_penalty
            
            # Normalize
            norm_time = effective_time / MAX_TIME
            norm_cost = base_cost / MAX_COST
            
            # Generalized Cost Function
            # We add a small flat factor for every edge (hop count penalty)
            weight = (w_time * norm_time) + (w_cost * norm_cost) + 0.05
            
            # Store it so shortest_path can use it
            G[u][v]["dynamic_weight"] = weight

        return G

    def optimize(self, impacts: dict[str, list[dict]], actionable_alerts: list[DisruptionAlert], scg: SupplyChainGraph) -> tuple[dict, list[dict]]:
        """
        Calculates the best reroutes for impacted shipments.
        Returns reroute options and an agent log.
        """
        logs = []
        reroutes = {} # shipment_id -> new_route
        
        # De-duplicate shipments (in case multiple alerts hit the same shipment)
        unique_shipments = {}
        for ship_list in impacts.values():
            for s in ship_list:
                unique_shipments[s["id"]] = s
                
        for s_id, shipment in unique_shipments.items():
            curr = shipment["current_node"]
            dest = shipment["destination"]
            
            if curr == dest:
                continue
                
            dynamic_G = self._build_dynamic_cost_graph(scg, shipment, actionable_alerts)
            
            try:
                # Calculate the 3 best paths using Yen's K shortest paths based on dynamic weight
                paths_generator = nx.shortest_simple_paths(dynamic_G, curr, dest, weight="dynamic_weight")
                
                best_paths = []
                for idx, path in enumerate(paths_generator):
                    if idx >= 3:
                        break
                    best_paths.append(path)
                    
                if best_paths:
                    best_route = best_paths[0]
                    
                    # Ensure path actually changed to be considered a 'reroute'
                    orig_path_from_here = shipment["planned_route"][shipment["planned_route"].index(curr):]
                    
                    if best_route != orig_path_from_here:
                        reroutes[s_id] = best_route
                        logs.append({
                            "agent": "Optimizer",
                            "action": f"Calculated alternate route for {s_id} (Priority: {shipment['priority']}). Optimal path hops: {len(best_route)}."
                        })
                    else:
                         logs.append({
                            "agent": "Optimizer",
                            "action": f"Checked {s_id}. Current route remains mathematically optimal despite delay."
                        })
                else:
                    logs.append({
                        "agent": "Optimizer",
                        "action": f"No viable alternate routes exist for {s_id}."
                    })
                    
            except nx.NetworkXNoPath:
                logs.append({
                    "agent": "Optimizer",
                    "action": f"CRITICAL: {s_id} is completely blocked from reaching destination."
                })
            except Exception as e:
                logs.append({
                    "agent": "Optimizer",
                    "action": f"Error calculating route for {s_id}: {str(e)}"
                })
                
        return reroutes, logs
