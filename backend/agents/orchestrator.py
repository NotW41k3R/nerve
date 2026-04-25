"""
orchestrator.py
Coordinates the multi-agent workflow (Scout → Mapper → Optimizer → Communicator).

Now passes dynamic risk_scores and cascade_debt into the Optimizer
so it can use the full 4-factor cost function, and passes alert context
into the Communicator for richer human-readable messages.

Tracks ALL shipments evaluated by the Optimizer (rerouted, optimal, blocked)
so that subsequent scan cycles don't redundantly re-evaluate them while the
same disruption landscape is active.
"""

from __future__ import annotations

from datetime import datetime, timezone

from backend.ml.anomaly import DisruptionAlert
from backend.graph.supply_graph import SupplyChainGraph

from backend.agents.scout import ScoutAgent
from backend.agents.mapper import MapperAgent
from backend.agents.optimizer import OptimizerAgent
from backend.agents.communicator import CommunicatorAgent


class AgentOrchestrator:
    def __init__(self):
        self.scout = ScoutAgent()
        self.mapper = MapperAgent()
        self.optimizer = OptimizerAgent()
        self.communicator = CommunicatorAgent()

        # Cache of ALL shipments evaluated by the optimizer.
        # {shipment_id: {"result": "rerouted"|"optimal"|"blocked", "route": [...] or None}}
        self.processed_shipments: dict[str, dict] = {}

        # The disrupted node set that was active when shipments were last processed.
        # When this changes, stale cache entries are invalidated.
        self._last_disrupted_nodes: frozenset[str] = frozenset()

        # Persistent reroute history — survives cache clears.
        # [{shipment_id, old_route, new_route, avoided_nodes, reason, timestamp}]
        self.reroute_history: list[dict] = []

    def clear_reroutes(self) -> None:
        """Clear all tracked state (e.g. when disruptions are manually cleared)."""
        self.processed_shipments.clear()
        self._last_disrupted_nodes = frozenset()

    def process_anomalies(
        self,
        alerts: list[DisruptionAlert],
        scg: SupplyChainGraph,
        risk_scores: dict[str, float] | None = None,
        cascade_debt: list[dict] | None = None,
    ) -> tuple[list[dict], dict]:
        """
        Run the full agent pipeline.

        Returns (agent_event_logs, reroutes_dict).
        """
        global_logs: list[dict] = []

        def append_logs(log_batch: list[dict]) -> None:
            ts = datetime.now(timezone.utc).isoformat()
            for entry in log_batch:
                entry["timestamp"] = ts
                global_logs.append(entry)

        # 1. Scout — filter actionable alerts
        actionable, s_logs = self.scout.inspect(alerts)
        if s_logs:
            append_logs(s_logs)

        if not actionable:
            # No high/critical alerts — release reroute locks if any
            if self.processed_shipments:
                rerouted_ids = [
                    sid for sid, info in self.processed_shipments.items()
                    if info["result"] == "rerouted"
                ]
                ts = datetime.now(timezone.utc).isoformat()
                if rerouted_ids:
                    for s_id in rerouted_ids:
                        global_logs.append({
                            "agent": "Monitor",
                            "action": f"All disruptions resolved. Releasing reroute lock on {s_id}.",
                            "timestamp": ts,
                        })
                self.processed_shipments.clear()
                self._last_disrupted_nodes = frozenset()
            return global_logs, {}

        # ── Detect disruption landscape changes ──────────────────
        current_disrupted = frozenset(a.node_id for a in actionable)

        if current_disrupted != self._last_disrupted_nodes:
            if self._last_disrupted_nodes:
                # Disruption landscape changed — selectively invalidate cache
                new_disruptions = current_disrupted - self._last_disrupted_nodes
                to_remove: list[str] = []

                for s_id, info in self.processed_shipments.items():
                    if info["result"] == "rerouted":
                        # Only invalidate rerouted shipments whose path is
                        # compromised by a NEWLY disrupted node
                        route = info.get("route", [])
                        if any(n in new_disruptions for n in route):
                            to_remove.append(s_id)
                    else:
                        # "optimal" and "blocked" results must be re-checked
                        # when the disruption set changes
                        to_remove.append(s_id)

                ts = datetime.now(timezone.utc).isoformat()
                for s_id in to_remove:
                    if self.processed_shipments[s_id]["result"] == "rerouted":
                        global_logs.append({
                            "agent": "Monitor",
                            "action": (
                                f"New disruption detected on rerouted path for {s_id}. "
                                f"Re-evaluating."
                            ),
                            "timestamp": ts,
                        })
                    del self.processed_shipments[s_id]

            self._last_disrupted_nodes = current_disrupted

        # 2. Mapper — find impacted shipments
        impacts, m_logs = self.mapper.map_impact(actionable, scg.shipments)
        if m_logs:
            append_logs(m_logs)
        if not impacts:
            return global_logs, {}

        # 3. Optimizer — pass processed_shipments so it can skip already-evaluated ones
        reroutes, o_logs = self.optimizer.optimize(
            impacts, actionable, scg,
            risk_scores=risk_scores,
            cascade_debt=cascade_debt,
            processed_shipments=self.processed_shipments,
        )
        if o_logs:
            append_logs(o_logs)

        # 4. Communicator — produce context-rich messages
        if reroutes:
            c_logs = self.communicator.communicate(
                reroutes, scg.shipments, actionable
            )
            if c_logs:
                append_logs(c_logs)

            # Apply reroutes to in-memory shipment state & record history
            disrupted_node_ids = {a.node_id for a in actionable}
            for s_id, new_path in reroutes.items():
                for ship in scg.shipments:
                    if ship["id"] == s_id:
                        old_route = list(ship["planned_route"])
                        curr = ship["current_node"]
                        try:
                            ci = ship["planned_route"].index(curr)
                            ship["planned_route"] = ship["planned_route"][:ci] + new_path
                        except ValueError:
                            ship["planned_route"] = new_path

                        # Record in persistent history
                        avoided = [n for n in old_route if n in disrupted_node_ids]
                        reasons = []
                        for a in actionable:
                            if a.node_id in avoided:
                                reasons.append(f"{a.node_name}: {'; '.join(a.reasons)}")
                        self.reroute_history.append({
                            "shipment_id": s_id,
                            "old_route": old_route,
                            "new_route": list(ship["planned_route"]),
                            "avoided_nodes": avoided,
                            "reason": "; ".join(reasons) if reasons else "Route optimization",
                            "timestamp": datetime.now(timezone.utc).isoformat(),
                        })

        return global_logs, reroutes
