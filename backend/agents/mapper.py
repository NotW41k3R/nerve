"""
mapper.py
The Mapper agent identifies shipments affected by a disruption.
"""

from backend.ml.anomaly import DisruptionAlert

class MapperAgent:
    def __init__(self):
        pass

    def map_impact(self, actionable_alerts: list[DisruptionAlert], shipments: list[dict]) -> tuple[dict[str, list[dict]], list[dict[str, str]]]:
        """
        Finds all shipments that are headed towards (or currently at) disrupted nodes.
        Returns a mapping of {alert_node_id: [impacted_shipments]} and an agent log.
        """
        impacts = {}
        logs = []

        for alert in actionable_alerts:
            disrupted_node = alert.node_id
            affected_ships = []
            
            for ship in shipments:
                if ship["status"] == "delivered":
                    continue
                    
                planned = ship.get("planned_route", [])
                
                # Check if the disrupted node is in their future path
                try:
                    curr_idx = planned.index(ship["current_node"])
                except ValueError:
                    # fallback if current_node isn't in planned
                    curr_idx = len(ship.get("route_taken", [])) - 1
                
                # Only care if the disruption is ahead of us or right here
                if disrupted_node in planned[curr_idx:]:
                    affected_ships.append(ship)
                    
            if affected_ships:
                impacts[disrupted_node] = affected_ships
                ship_ids = [s["id"] for s in affected_ships]
                # Keep logs readable
                if len(ship_ids) > 3:
                    ship_str = f"{', '.join(ship_ids[:3])}... (+{len(ship_ids)-3} more)"
                else:
                    ship_str = ", ".join(ship_ids)
                    
                logs.append({
                    "agent": "Mapper",
                    "action": f"Identified {len(affected_ships)} shipment(s) on collision course with {disrupted_node} ({ship_str}). Escalating to Optimizer."
                })
            else:
                logs.append({
                    "agent": "Mapper",
                    "action": f"No active shipments are routed through {disrupted_node}. Stand down."
                })

        return impacts, logs
