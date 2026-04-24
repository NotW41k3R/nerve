"""
scout.py
The Scout agent validates raw anomalies.
"""

from typing import Any
from backend.ml.anomaly import DisruptionAlert, Severity

class ScoutAgent:
    def __init__(self):
        pass

    def inspect(self, alerts: list[DisruptionAlert]) -> tuple[list[DisruptionAlert], list[dict[str, str]]]:
        """
        Filters raw alerts and decides which ones warrant an active rerouting response.
        Returns the actionable alerts and an agent log.
        """
        actionable = []
        logs = []
        
        for a in alerts:
            # Scout decides only HIGH or CRITICAL alerts threaten the network heavily enough to reroute
            if a.severity in [Severity.HIGH, Severity.CRITICAL]:
                actionable.append(a)
                logs.append({
                    "agent": "Scout",
                    "action": f"Verified {a.severity.value} disruption at {a.node_name} (+{a.estimated_delay_hrs}h delay). Escalating to Mapper."
                })
                
        return actionable, logs
