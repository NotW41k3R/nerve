"""
communicator.py
Translates complex routing decisions into human-readable insights
per Section 7.4 of the detailed ideation.

Messages now include:
  • The disruption reason (weather event, congestion)
  • Which shipment was rerouted and its priority
  • The new path
  • Estimated impact (delay avoided, cost trade-off)
"""

from __future__ import annotations
from backend.ml.anomaly import DisruptionAlert


class CommunicatorAgent:
    def __init__(self):
        pass

    def communicate(
        self,
        reroutes: dict[str, list[str]],
        shipments: list[dict],
        actionable_alerts: list[DisruptionAlert],
    ) -> list[dict[str, str]]:
        """
        Draft context-rich messages for each rerouted shipment.
        """
        logs: list[dict[str, str]] = []

        # Build a quick lookup of shipment details
        ship_lookup: dict[str, dict] = {}
        for s in shipments:
            ship_lookup[s["id"]] = s

        # Build alert summaries keyed by node
        alert_reasons: dict[str, str] = {}
        alert_delays: dict[str, float] = {}
        for a in actionable_alerts:
            alert_reasons[a.node_id] = "; ".join(a.reasons)
            alert_delays[a.node_id] = a.estimated_delay_hrs

        for s_id, new_route in reroutes.items():
            ship = ship_lookup.get(s_id, {})
            priority = ship.get("priority", "unknown").upper()
            route_str = " → ".join(new_route)

            # Find which disrupted node this shipment was avoiding
            planned = ship.get("planned_route", [])
            avoided_node = None
            avoided_reason = ""
            avoided_delay = 0.0
            for node_id in planned:
                if node_id in alert_reasons:
                    avoided_node = node_id
                    avoided_reason = alert_reasons[node_id]
                    avoided_delay = alert_delays.get(node_id, 0)
                    break

            if avoided_node and avoided_reason:
                msg = (
                    f"[REROUTED] {s_id} (Priority: {priority}) — "
                    f"Disruption at {avoided_node}: {avoided_reason}. "
                    f"Avoiding est. +{avoided_delay:.0f}h delay. "
                    f"New path: {route_str}."
                )
            else:
                msg = (
                    f"[REROUTED] {s_id} (Priority: {priority}) — "
                    f"New optimal path: {route_str}."
                )

            logs.append({"agent": "Communicator", "action": msg})

        return logs
