"""
supply_graph.py
Loads mock_data.json into a NetworkX DiGraph and provides
helper methods to inspect the supply-chain network.
"""

import json
from pathlib import Path
from typing import Any

import networkx as nx


DATA_PATH = Path(__file__).resolve().parent.parent / "mock_data.json"


class SupplyChainGraph:
    """Directed graph representation of the supply-chain network."""

    def __init__(self, data_path: str | Path = DATA_PATH) -> None:
        self.data_path = Path(data_path)
        self.raw: dict[str, Any] = {}
        self.graph: nx.DiGraph = nx.DiGraph()
        self.shipments: list[dict] = []

        self._load()

    # ── data loading ──────────────────────────────────────────────

    def _load(self) -> None:
        """Read JSON and populate the graph."""
        with open(self.data_path, "r", encoding="utf-8") as f:
            self.raw = json.load(f)

        self._add_nodes(self.raw["nodes"])
        self._add_edges(self.raw["routes"])
        self.shipments = self.raw["shipments"]

    def _add_nodes(self, nodes: list[dict]) -> None:
        """Add every node with its full attribute dict."""
        for node in nodes:
            nid = node["id"]
            self.graph.add_node(
                nid,
                name=node["name"],
                type=node["type"],
                location=node["location"],
                capacity=node["capacity"],
                processing_time_hrs=node["processing_time_hrs"],
                current_load=node["current_load"],
                status=node["status"],
                risk_level=node["risk_level"],
            )

    def _add_edges(self, routes: list[dict]) -> None:
        """Add every route as a directed edge with attributes."""
        for route in routes:
            self.graph.add_edge(
                route["from_node"],
                route["to_node"],
                id=route["id"],
                transport_mode=route["transport_mode"],
                distance_km=route["distance_km"],
                base_transit_time_hrs=route["base_transit_time_hrs"],
                cost_per_unit=route["cost_per_unit"],
                risk_factor=route["risk_factor"],
                status=route["status"],
            )

    # ── inspection helpers ────────────────────────────────────────

    def summary(self) -> str:
        """Return a compact text summary of the network."""
        lines: list[str] = []
        lines.append("=" * 64)
        lines.append("  SUPPLY-CHAIN NETWORK SUMMARY")
        lines.append("=" * 64)
        lines.append(f"  Nodes : {self.graph.number_of_nodes()}")
        lines.append(f"  Edges : {self.graph.number_of_edges()}")
        lines.append(f"  Shipments loaded : {len(self.shipments)}")
        lines.append("")

        # ── nodes by type ──
        type_groups: dict[str, list[str]] = {}
        for nid, attrs in self.graph.nodes(data=True):
            ntype = attrs.get("type", "unknown")
            type_groups.setdefault(ntype, []).append(nid)

        lines.append("  NODES BY TYPE")
        lines.append("  " + "-" * 40)
        for ntype, nids in sorted(type_groups.items()):
            lines.append(f"    {ntype:24s} ({len(nids)})")
            for nid in nids:
                name = self.graph.nodes[nid]["name"]
                status = self.graph.nodes[nid]["status"]
                risk = self.graph.nodes[nid]["risk_level"]
                lines.append(f"      {nid}  {name:36s}  status={status:12s}  risk={risk}")
        lines.append("")

        # ── edges grouped by transport mode ──
        mode_groups: dict[str, list[tuple]] = {}
        for u, v, attrs in self.graph.edges(data=True):
            mode = attrs.get("transport_mode", "unknown")
            mode_groups.setdefault(mode, []).append((u, v, attrs))

        lines.append("  ROUTES BY TRANSPORT MODE")
        lines.append("  " + "-" * 40)
        for mode, edges in sorted(mode_groups.items()):
            lines.append(f"    {mode} ({len(edges)} routes)")
            for u, v, attrs in edges:
                rid = attrs["id"]
                dist = attrs["distance_km"]
                time = attrs["base_transit_time_hrs"]
                cost = attrs["cost_per_unit"]
                lines.append(
                    f"      {rid}  {u} -> {v}   "
                    f"{dist:>7,} km   {time:>4}h   ${cost}/unit"
                )
        lines.append("")

        # ── shipment status breakdown ──
        status_counts: dict[str, int] = {}
        for s in self.shipments:
            st = s["status"]
            status_counts[st] = status_counts.get(st, 0) + 1

        lines.append("  SHIPMENT STATUS BREAKDOWN")
        lines.append("  " + "-" * 40)
        for st, count in sorted(status_counts.items()):
            lines.append(f"    {st:16s} : {count}")
        lines.append("")
        lines.append("=" * 64)

        return "\n".join(lines)

    def print_summary(self) -> None:
        """Print the network summary to stdout."""
        print(self.summary())


# ── standalone run ────────────────────────────────────────────────
if __name__ == "__main__":
    scg = SupplyChainGraph()
    scg.print_summary()
