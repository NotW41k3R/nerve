"""
optimizer.py
The Optimizer agent computes alternate routes using a 4-factor
dynamic cost function per Section 7.3 of the detailed ideation:

    cost = w₁·time + w₂·monetary_cost + w₃·risk + w₄·cascade_impact

Weights are priority-aware (high-priority shipments pay more attention
to time and risk; low-priority shipments focus on monetary cost).

Supports evaluation caching: the orchestrator passes a mutable
processed_shipments dict.  Shipments already present are skipped
(no redundant graph computation), and newly evaluated shipments are
added to the dict so subsequent scan cycles skip them too.
"""

import networkx as nx
from backend.graph.supply_graph import SupplyChainGraph
from backend.ml.anomaly import DisruptionAlert


# Priority → weight vectors (time, cost, risk, cascade)
PRIORITY_WEIGHTS = {
    "critical": (0.55, 0.05, 0.25, 0.15),
    "high":     (0.50, 0.10, 0.25, 0.15),
    "medium":   (0.30, 0.30, 0.20, 0.20),
    "low":      (0.10, 0.50, 0.25, 0.15),
}

# Normalization constants (approximate domain maximums)
MAX_TIME = 120.0      # hours
MAX_COST = 2500.0     # $/unit
MAX_CASCADE = 60.0    # R0 score


class OptimizerAgent:
    def __init__(self):
        pass

    def _build_dynamic_cost_graph(
        self,
        scg: SupplyChainGraph,
        shipment: dict,
        alerts: list[DisruptionAlert],
        risk_scores: dict[str, float] | None = None,
        cascade_debt: list[dict] | None = None,
    ) -> nx.DiGraph:
        """
        Build a copy of the graph where each edge has a 'dynamic_weight'
        computed from the 4-factor cost function, tuned to the shipment's
        priority level.
        """
        if risk_scores is None:
            risk_scores = {}
        if cascade_debt is None:
            cascade_debt = []

        # Alert delay penalties: node_id → extra hours
        penalties: dict[str, float] = {}
        for a in alerts:
            penalties[a.node_id] = max(penalties.get(a.node_id, 0), a.estimated_delay_hrs)

        # Cascade debt lookup: node_id → score
        cascade_lookup: dict[str, float] = {}
        for entry in cascade_debt:
            cascade_lookup[entry["node_id"]] = entry["cascade_debt"]

        G = scg.graph.copy()

        priority = shipment.get("priority", "low").lower()
        w_time, w_cost, w_risk, w_cascade = PRIORITY_WEIGHTS.get(
            priority, PRIORITY_WEIGHTS["medium"]
        )

        for u, v, attrs in G.edges(data=True):
            base_time = attrs.get("base_transit_time_hrs", 10)
            base_cost = attrs.get("cost_per_unit", 100)

            # Time: base transit + any disruption delay at the destination
            effective_time = base_time + penalties.get(v, 0.0)

            # Risk: dynamic risk_score of the destination node
            dest_risk = risk_scores.get(v, 0.0)  # already ∈ [0, 1]

            # Cascade: structural fragility of the destination node
            dest_cascade = cascade_lookup.get(v, 0.0)

            # Normalize and compute composite weight
            norm_time = effective_time / MAX_TIME
            norm_cost = base_cost / MAX_COST
            norm_cascade = dest_cascade / MAX_CASCADE

            weight = (
                w_time * norm_time
                + w_cost * norm_cost
                + w_risk * dest_risk        # already [0, 1]
                + w_cascade * norm_cascade
                + 0.02                       # small hop penalty
            )

            G[u][v]["dynamic_weight"] = weight

        return G

    def optimize(
        self,
        impacts: dict[str, list[dict]],
        actionable_alerts: list[DisruptionAlert],
        scg: SupplyChainGraph,
        risk_scores: dict[str, float] | None = None,
        cascade_debt: list[dict] | None = None,
        processed_shipments: dict[str, dict] | None = None,
    ) -> tuple[dict, list[dict]]:
        """
        Calculate the best reroutes for impacted shipments using
        Yen's K-shortest paths on the dynamically weighted graph.

        processed_shipments is a mutable dict maintained by the orchestrator.
        Shipments already present are skipped; newly evaluated shipments are
        added in-place so future scan cycles skip them automatically.
        """
        if processed_shipments is None:
            processed_shipments = {}

        logs: list[dict] = []
        reroutes: dict[str, list[str]] = {}

        # Counters for the summary log of skipped shipments
        skipped_rerouted = 0
        skipped_optimal = 0
        skipped_blocked = 0

        # De-duplicate shipments across alerts
        unique_shipments: dict[str, dict] = {}
        for ship_list in impacts.values():
            for s in ship_list:
                unique_shipments[s["id"]] = s

        for s_id, shipment in unique_shipments.items():
            curr = shipment["current_node"]
            dest = shipment["destination"]

            if curr == dest:
                continue

            # ── Skip if already evaluated for this disruption set ──
            if s_id in processed_shipments:
                result = processed_shipments[s_id]["result"]
                if result == "rerouted":
                    skipped_rerouted += 1
                elif result == "optimal":
                    skipped_optimal += 1
                elif result == "blocked":
                    skipped_blocked += 1
                continue

            # ── Standard optimization ────────────────────────────
            dynamic_G = self._build_dynamic_cost_graph(
                scg, shipment, actionable_alerts, risk_scores, cascade_debt
            )

            try:
                paths_gen = nx.shortest_simple_paths(
                    dynamic_G, curr, dest, weight="dynamic_weight"
                )

                best_paths = []
                for idx, path in enumerate(paths_gen):
                    if idx >= 3:
                        break
                    best_paths.append(path)

                if not best_paths:
                    processed_shipments[s_id] = {"result": "blocked", "route": None}
                    logs.append({
                        "agent": "Optimizer",
                        "action": f"No viable alternate routes exist for {s_id}.",
                    })
                    continue

                best_route = best_paths[0]

                # Compare against current planned route from current node onward
                planned = shipment.get("planned_route", [])
                try:
                    ci = planned.index(curr)
                    orig_remaining = planned[ci:]
                except ValueError:
                    orig_remaining = []

                if best_route != orig_remaining:
                    reroutes[s_id] = best_route
                    processed_shipments[s_id] = {"result": "rerouted", "route": best_route}

                    # Compute original vs new cost for the communicator
                    orig_cost = self._path_cost(dynamic_G, orig_remaining) if len(orig_remaining) > 1 else None
                    new_cost = self._path_cost(dynamic_G, best_route)
                    savings_pct = ""
                    if orig_cost and orig_cost > 0:
                        savings_pct = f" ({round((1 - new_cost/orig_cost)*100)}% lower cost)"

                    logs.append({
                        "agent": "Optimizer",
                        "action": (
                            f"Rerouted {s_id} (Priority: {shipment['priority']}). "
                            f"New path: {len(best_route)} hops{savings_pct}."
                        ),
                    })
                else:
                    processed_shipments[s_id] = {"result": "optimal", "route": None}
                    logs.append({
                        "agent": "Optimizer",
                        "action": f"Checked {s_id}. Current route remains optimal despite disruption.",
                    })

            except nx.NetworkXNoPath:
                processed_shipments[s_id] = {"result": "blocked", "route": None}
                logs.append({
                    "agent": "Optimizer",
                    "action": f"CRITICAL: {s_id} is completely blocked from reaching destination.",
                })
            except Exception as e:
                logs.append({
                    "agent": "Optimizer",
                    "action": f"Error calculating route for {s_id}: {e}",
                })

        # ── Summary log for skipped (already-evaluated) shipments ──
        skipped_total = skipped_rerouted + skipped_optimal + skipped_blocked
        if skipped_total > 0:
            parts = []
            if skipped_rerouted:
                parts.append(f"{skipped_rerouted} rerouted")
            if skipped_optimal:
                parts.append(f"{skipped_optimal} on optimal path")
            if skipped_blocked:
                parts.append(f"{skipped_blocked} blocked")
            logs.append({
                "agent": "Monitor",
                "action": (
                    f"{skipped_total} shipment(s) already evaluated — "
                    f"standing by ({', '.join(parts)})."
                ),
            })

        return reroutes, logs

    @staticmethod
    def _path_cost(G: nx.DiGraph, path: list[str]) -> float:
        """Sum dynamic_weight along a path."""
        total = 0.0
        for i in range(len(path) - 1):
            u, v = path[i], path[i + 1]
            if G.has_edge(u, v):
                total += G[u][v].get("dynamic_weight", 0)
        return total
