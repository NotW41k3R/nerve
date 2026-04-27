# Backend Hosting Roadmap: Render

To successfully deploy the Nerve backend as a **persistent web service** on Render, we must prepare the application for a long-running, autonomous environment.

*Note: Port binding, autonomous scan loops, and LLM rate-limit throttling have already been implemented!*

Here is a checklist of the remaining architectural problems that must be solved before deployment:

## 1. WebSockets & Connection Drops
**Problem:** The frontend `WebSocketContext.jsx` connects to `ws://localhost:8000`. In production, this must dynamically switch to `wss://<your-render-url>`. Additionally, cloud load balancers will drop idle WebSocket connections after 30-60 seconds.
**Fix:** 
- Implement a ping/pong heartbeat mechanism in the WebSocket connection to keep the tunnel alive.
- Update the frontend to gracefully handle disconnects and auto-reconnect to the `wss://` endpoint.

## 2. Free-Tier Sleep Constraints
**Problem:** If you use Render's Free Tier, the server goes to sleep after 15 minutes of receiving no HTTP requests. If the server sleeps, the background autonomous loop dies, and the supply chain freezes until someone opens the dashboard again.
**Fix:** 
- **Option A:** Upgrade to Render's $7/mo tier (keeps it alive 24/7).
- **Option B:** Set up a free external ping service (like UptimeRobot or cron-job.org) to hit the `/api/agents/health` endpoint every 10 minutes to prevent the server from spinning down.

## 3. Secure CORS Configuration
**Problem:** FastAPI is currently configured to allow all origins (`allow_origins=["*"]`). While fine for a hackathon, this allows any website on the internet to connect to your backend and run expensive LLM scans on your Groq API key.
**Fix:** Lock down the CORS middleware to only accept requests from your exact Vercel frontend URL (e.g., `https://nerve-supply-chain.vercel.app`).

## 4. Global State Constraints
**Problem:** We currently store `weather_overrides` and `clients` (WebSocket connections) in global memory. 
**Fix:** Because you are deploying to Render as a standard Web Service, you are strictly using **1 instance** (no horizontal auto-scaling). This means keeping state in global memory is completely fine for this hackathon! Just be aware that if you ever scale to multiple instances, you would need Redis.

---
Backend Deployment Constraints & Reliability Notes (For Agent Awareness)

The system is being deployed as a single-instance persistent backend on Render. The following constraints and behaviors must be assumed and handled implicitly by all agent logic and orchestration flows.

1. WebSocket Instability
   WebSocket connections are not guaranteed to be persistent. Connections may drop due to deploys, cold starts, or infrastructure resets.
   Implication:

* Do not assume continuous client connectivity.
* All critical processing must be backend-driven, not dependent on active clients.
* State updates must not rely on successful message delivery.

2. Ephemeral In-Memory State
   All global in-memory state (e.g., weather_overrides, connected clients, cached computations) is lost on server restart or sleep.
   Implication:

* Treat in-memory state as non-persistent.
* System must recover gracefully with default or recomputed values.
* Critical data must originate from durable sources (database or recomputation).

3. Background Loop Volatility
   Autonomous loops may restart due to deploys or crashes.
   Implication:

* Each cycle must be self-contained and idempotent.
* No reliance on previous loop iteration state.
* Failures must not terminate the loop permanently.

4. Cold Start Delays
   The system may take 20–40 seconds to become responsive after inactivity.
   Implication:

* Initial delays are expected and not indicative of failure.
* Agents must not assume immediate responsiveness of dependent services.

5. Concurrent Execution Risk
   Multiple scan triggers (manual, scheduled, or repeated requests) may overlap.
   Implication:

* Operations must be safe under concurrent execution.
* Avoid duplicate side effects or conflicting updates.
* Prefer stateless or conflict-tolerant logic.

6. Network Variability
   Requests between frontend and backend may experience latency or transient failure.
   Implication:

* Do not assume guaranteed delivery.
* Design outputs to be recomputable and non-critical if missed.

7. Logging as Primary Observability
   Runtime logs are the primary debugging mechanism in production.
   Implication:

* All significant actions, decisions, and failures must be logged clearly.
* Silent failure states must be avoided.

Operational Principle
The system must behave correctly under restart, reconnection, duplication, and delay. All agent logic should be resilient to partial failure, non-persistent state, and intermittent connectivity.

This environment favors stateless, repeatable, and fault-tolerant design over tightly coupled or state-dependent execution.

---

## 🧪 Testing the Backend Locally

To ensure the backend is robust before deploying to a cloud host, follow these testing procedures:

### 1. Swagger Interactive UI
FastAPI automatically generates a testing interface for all endpoints.
- **Action:** Start the backend (`python -m backend.main`) and navigate to `http://localhost:8000/docs`.
- **Test:** You can directly execute `GET /api/network` or `POST /api/scan` directly from your browser without needing the React frontend or Postman.

### 2. Manual Scan Overrides
If you don't want to wait 60 seconds for the autonomous loop to fire during testing:
- **Action:** Use the `POST /api/scan` endpoint.
- **Test:** This bypasses the background sleep timer and instantly forces the Multi-Agent orchestrator to evaluate the current network state.

### 3. Agent Health Diagnostic
- **Action:** Hit the `GET /api/agents/health` endpoint.
- **Test:** Validates that the Groq LLM API key is correctly configured and the agents are responding. (This is the same endpoint you should provide to `cron-job.org` to keep a free Render instance awake).

### 4. WebSocket Connectivity
- **Action:** Open your browser's Developer Tools (F12) -> Network -> WS (WebSockets) while on the frontend.
- **Test:** Verify the connection to `ws://localhost:8000/ws` is established. Every 60 seconds, you should see a new binary/text frame arrive containing the "disruption_scan" payload.
