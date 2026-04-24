"""
main.py
FastAPI server with a WebSocket endpoint that pushes live
weather disruption alerts to connected browsers every 10 seconds.

Run:
    python -m backend.main
"""

from __future__ import annotations

import asyncio
import json
import logging
from contextlib import asynccontextmanager
from dataclasses import asdict
from datetime import datetime, timezone
from typing import Any

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from backend.graph import SupplyChainGraph
from backend.graph.cascade_model import calculate_cascade_debt
from backend.feeds.weather import WeatherFeed
from backend.ml.anomaly import AnomalyDetector, DisruptionAlert
from backend.ml.risk_horizon import generate_risk_horizon
from backend.agents.orchestrator import AgentOrchestrator

# ── logging ───────────────────────────────────────────────────────
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)-7s | %(message)s",
    datefmt="%H:%M:%S",
)
log = logging.getLogger("nerve")

# ── config ────────────────────────────────────────────────────────
SCAN_INTERVAL_SECONDS = 10
HOST = "0.0.0.0"
PORT = 8000

# ── shared state ──────────────────────────────────────────────────
scg = SupplyChainGraph()
weather_feed = WeatherFeed(dict(scg.graph.nodes(data=True)))
detector = AnomalyDetector()
agent_orchestrator = AgentOrchestrator()

# connected WebSocket clients
clients: set[WebSocket] = set()


# ── helpers ───────────────────────────────────────────────────────

def alert_to_dict(alert: DisruptionAlert) -> dict[str, Any]:
    """Serialize a DisruptionAlert to a JSON-safe dict."""
    d = asdict(alert)
    d["severity"] = alert.severity.value
    return d


def build_payload(alerts: list[DisruptionAlert], agent_logs: list = None) -> str:
    """Build the JSON payload that gets pushed over WebSocket."""
    if agent_logs is None:
        agent_logs = []
    weather_summary = []
    for nw in weather_feed.results.values():
        if nw.fetched:
            weather_summary.append({
                "node_id": nw.node_id,
                "node_name": nw.node_name,
                "temperature_c": nw.temperature_c,
                "humidity_pct": nw.humidity_pct,
                "precipitation_mm": nw.precipitation_mm,
                "wind_speed_kmh": nw.wind_speed_kmh,
                "wind_gusts_kmh": nw.wind_gusts_kmh,
                "weather_code": nw.weather_code,
                "condition": nw.weather_label,
            })

    payload = {
        "type": "disruption_scan",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "alerts_count": len(alerts),
        "alerts": [alert_to_dict(a) for a in alerts],
        "weather": weather_summary,
        "cascade_debt": calculate_cascade_debt(scg),
        "risk_horizon": generate_risk_horizon(alerts),
        "agent_logs": agent_logs,
        "network": {
            "nodes": scg.graph.number_of_nodes(),
            "edges": scg.graph.number_of_edges(),
            "shipments": len(scg.shipments),
        },
    }
    return json.dumps(payload, default=str)


async def broadcast(message: str) -> None:
    """Send a message to every connected WebSocket client."""
    disconnected: set[WebSocket] = set()
    for ws in clients:
        try:
            await ws.send_text(message)
        except Exception:
            disconnected.add(ws)
    clients.difference_update(disconnected)


# ── background scanner ────────────────────────────────────────────

async def scan_loop() -> None:
    """
    Every SCAN_INTERVAL_SECONDS:
      1. Fetch fresh weather for all nodes
      2. Run anomaly detection
      3. Push results to all connected clients
    """
    log.info("Scanner started  (interval=%ds)", SCAN_INTERVAL_SECONDS)
    while True:
        try:
            # run blocking I/O in a thread so we don't stall the event loop
            loop = asyncio.get_running_loop()
            await loop.run_in_executor(None, weather_feed.fetch_all, 0.15)

            alerts = detector.evaluate(weather_feed.results)
            
            # Run agents
            agent_logs, _ = agent_orchestrator.process_anomalies(alerts, scg)

            # terminal logging
            if alerts:
                log.warning(
                    "DISRUPTIONS DETECTED: %d alert(s)", len(alerts)
                )
                for a in alerts:
                    log.warning(
                        "  [%s] %s (%s) — est delay +%dh | %s",
                        a.severity.value,
                        a.node_id,
                        a.node_name,
                        a.estimated_delay_hrs,
                        "; ".join(a.reasons),
                    )
            else:
                log.info("Scan complete — no disruptions")
                
            if agent_logs:
                for alog in agent_logs:
                    log.info("  [%s API] %s", alog["agent"].upper(), alog["action"])

            # push to browsers
            if clients:
                msg = build_payload(alerts, agent_logs)
                await broadcast(msg)
                log.info("Pushed to %d client(s)", len(clients))
            else:
                log.info("No clients connected, skipping broadcast")

        except Exception:
            log.exception("Error in scan loop")

        await asyncio.sleep(SCAN_INTERVAL_SECONDS)


# ── lifespan (start/stop background task) ─────────────────────────

@asynccontextmanager
async def lifespan(app: FastAPI):
    task = asyncio.create_task(scan_loop())
    log.info(
        "Nerve server ready — ws://localhost:%d/ws  |  "
        "Network: %d nodes, %d edges, %d shipments",
        PORT,
        scg.graph.number_of_nodes(),
        scg.graph.number_of_edges(),
        len(scg.shipments),
    )
    yield
    task.cancel()
    try:
        await task
    except asyncio.CancelledError:
        pass


# ── FastAPI app ───────────────────────────────────────────────────

app = FastAPI(
    title="Nerve — Supply Chain Monitor",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


# ── REST endpoints ────────────────────────────────────────────────

@app.get("/")
async def root():
    return {
        "service": "Nerve — Supply Chain Monitor",
        "status": "running",
        "network": {
            "nodes": scg.graph.number_of_nodes(),
            "edges": scg.graph.number_of_edges(),
            "shipments": len(scg.shipments),
        },
    }


@app.get("/api/network")
async def get_network():
    """Return full node + edge data for the frontend map."""
    nodes = []
    for nid, attrs in scg.graph.nodes(data=True):
        nodes.append({"id": nid, **attrs})
    edges = []
    for u, v, attrs in scg.graph.edges(data=True):
        edges.append({"from": u, "to": v, **attrs})
    return {"nodes": nodes, "edges": edges}


@app.get("/api/shipments")
async def get_shipments():
    return {"shipments": scg.shipments}


@app.get("/api/shipments/{shipment_id}")
async def get_shipment(shipment_id: str):
    """Return details for a specific shipment by ID."""
    for s in scg.shipments:
        if s["id"] == shipment_id:
            return s
    
    from fastapi import HTTPException
    raise HTTPException(status_code=404, detail="Shipment not found")


@app.get("/api/alerts")
async def get_alerts():
    """Return the latest cached alerts (from the last scan cycle)."""
    return {
        "alerts_count": len(detector.alerts),
        "alerts": [alert_to_dict(a) for a in detector.alerts],
    }


# ── WebSocket endpoint ────────────────────────────────────────────

@app.websocket("/ws")
async def websocket_endpoint(ws: WebSocket):
    await ws.accept()
    clients.add(ws)
    log.info("Client connected  (%d total)", len(clients))

    # immediately send latest data on connect
    try:
        msg = build_payload(detector.alerts)
        await ws.send_text(msg)
    except Exception:
        pass

    try:
        # keep the connection alive; listen for pings / messages
        while True:
            _ = await ws.receive_text()
    except WebSocketDisconnect:
        pass
    finally:
        clients.discard(ws)
        log.info("Client disconnected  (%d remaining)", len(clients))


# ── entry point ───────────────────────────────────────────────────

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("backend.main:app", host=HOST, port=PORT, reload=False)
