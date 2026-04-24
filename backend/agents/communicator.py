"""
communicator.py
Translates complex routing algorithms into plain-english insights.
"""

class CommunicatorAgent:
    def __init__(self):
        pass

    def communicate(self, reroutes: dict[str, list[str]]) -> list[dict[str, str]]:
        """
        Drafts messages summarizing the actions taken.
        Returns the final logs.
        """
        logs = []
        for s_id, new_route in reroutes.items():
            route_str = " -> ".join(new_route)
            
            logs.append({
                "agent": "Communicator",
                "action": f"[SUCCESS] Shipment {s_id} has been automatically re-routed. New path: {route_str}."
            })
            
        return logs
