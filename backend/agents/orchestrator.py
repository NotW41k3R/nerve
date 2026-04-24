"""
orchestrator.py
Coordinates the multi-agent workflow (Scout → Mapper → Optimizer → Communicator).

Now passes dynamic risk_scores and cascade_debt into the Optimizer
so it can use the full 4-factor cost function, and passes alert context
into the Communicator for richer human-readable messages.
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
            return global_logs, {}

        # 2. Mapper — find impacted shipments
        impacts, m_logs = self.mapper.map_impact(actionable, scg.shipments)
        if m_logs:
            append_logs(m_logs)
        if not impacts:
            return global_logs, {}

        # 3. Optimizer — compute reroutes with full 4-factor cost
        reroutes, o_logs = self.optimizer.optimize(
            impacts, actionable, scg,
            risk_scores=risk_scores,
            cascade_debt=cascade_debt,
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

            # Apply reroutes to in-memory shipment state
            for s_id, new_path in reroutes.items():
                for ship in scg.shipments:
                    if ship["id"] == s_id:
                        curr = ship["current_node"]
                        try:
                            ci = ship["planned_route"].index(curr)
                            ship["planned_route"] = ship["planned_route"][:ci] + new_path
                        except ValueError:
                            ship["planned_route"] = new_path

        return global_logs, reroutes
