"""
orchestrator.py
Coordinates the multi-agent workflow.
"""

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

    def process_anomalies(self, alerts: list[DisruptionAlert], scg: SupplyChainGraph) -> tuple[list[dict], dict]:
        """
        Runs the full agent pipeline.
        Returns the agent event logs and any recommended reroutes.
        """
        global_logs = []
        
        # Helper to add standard timestamps to logs
        def append_logs(log_batch):
            for entry in log_batch:
                entry["timestamp"] = datetime.now(timezone.utc).isoformat()
                global_logs.append(entry)

        # 1. Scout
        actionable, s_logs = self.scout.inspect(alerts)
        if s_logs: append_logs(s_logs)
        
        if not actionable:
            return global_logs, {}

        # 2. Mapper
        impacts, m_logs = self.mapper.map_impact(actionable, scg.shipments)
        if m_logs: append_logs(m_logs)

        if not impacts:
            return global_logs, {}

        # 3. Optimizer
        reroutes, o_logs = self.optimizer.optimize(impacts, actionable, scg)
        if o_logs: append_logs(o_logs)

        # 4. Communicator
        if reroutes:
            c_logs = self.communicator.communicate(reroutes)
            if c_logs: append_logs(c_logs)

            # Apply the reroutes to the actual graph simulation in memory
            for s_id, new_path in reroutes.items():
                for ship in scg.shipments:
                    if ship["id"] == s_id:
                        # Update the planned route dynamically
                        curr = ship["current_node"]
                        curr_idx = ship["planned_route"].index(curr)
                        ship["planned_route"] = ship["planned_route"][:curr_idx] + new_path

        return global_logs, reroutes
