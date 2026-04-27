# NERVE - SYSTEM TEST DIAGNOSTICS & SERVERLESS HOTFIXES

After running a full system test on all endpoints, the core REST capabilities (database inserts, mapping, queries) are successfully working. However, serious architectural blockers remain for a **Vercel Serverless Deployment**.

The following critical problems were identified during testing and must be resolved before deploying:

## 1. Vercel Timeout Risk via LLM Rate Limits (`POST /api/scan`)
**Problem:**
The `/api/scan` endpoint currently blocks while waiting for the `AgentOrchestrator` to query the Groq LLM API. During testing, Groq hit a `429 Too Many Requests` rate limit, causing the API to sleep and retry. The scan request took **>30 seconds** to return.
**Serverless Impact:** 
Vercel Hobby tier strictly limits function execution to **10 seconds** (60s on Pro). If the LLM causes the function to wait, Vercel will kill the process, resulting in a `504 Gateway Timeout`. The AI routing will silently fail.
**Required Fix:**
- **Short-term:** Reduce the number of LLM calls in the agent pipeline or enforce strict timeout limits per LLM call. 
- **Long-term:** Decouple LLM processing from the HTTP request. Use a serverless-friendly message queue (like Upstash QStash) to trigger AI processing asynchronously in the background.

## 2. WebSockets Are Not Supported on Vercel (`/ws`)
**Problem:**
The frontend relies on the `ws://localhost:8000/ws` endpoint to maintain a long-lived connection and stream disruption alerts to the UI.
**Serverless Impact:**
Vercel Serverless Functions **do not support WebSockets**. They are built to wake up, serve an HTTP request, and immediately shut down. The WebSocket connection will fail immediately in production.
**Required Fix:**
- Replace the WebSocket implementation with a managed real-time service (e.g., **Pusher**, **Ably**, or **Supabase Realtime**).
- Alternatively, rewrite the frontend to use standard HTTP polling (fetching `/api/alerts` every 5 seconds) which works perfectly on Vercel.

## 3. Ephemeral In-Memory State (`weather_overrides` & `scg`)
**Problem:**
The application relies heavily on global variables in `main.py` to store state:
- `weather_overrides = {}` stores disruption simulations in memory.
- `scg = SupplyChainGraph()` caches the network and appends newly booked shipments to memory (`scg.shipments.append(new_shipment)`).
**Serverless Impact:**
Vercel handles requests across multiple temporary instances. A disruption simulated on one request (`POST /api/disruption/simulate`) will be stored in the RAM of *one* lambda instance, and will be completely invisible to the next scan request if it hits a different instance.
**Required Fix:**
- Eliminate all global state. 
- `weather_overrides` must be stored in MongoDB or a serverless Redis store (like Upstash Redis).
- `SupplyChainGraph` should be constructed dynamically per-request using data fetched directly from MongoDB, rather than persisting globally.

## 4. Blocking Synchronous DB Calls in Async Event Loop
**Problem:**
The `refresh_from_db()` method in `SupplyChainGraph` uses PyMongo (the synchronous MongoDB client). This function is called directly inside asynchronous endpoints like `/api/scan`.
**Serverless Impact:**
Mixing sync IO operations inside Python's async event loop blocks the entire thread, negating the concurrency benefits of FastAPI and causing severe performance bottlenecks under load.
**Required Fix:**
- Rewrite graph hydration to use `motor` (the async client).
- Change `scg.refresh_from_db()` to an async function (`await scg.refresh_from_db()`).

---

### Summary of Action Items:
1. Strip out FastAPI WebSocket logic and replace with HTTP polling.
2. Remove global variables (`weather_overrides`) and save simulation data to MongoDB.
3. Optimize or queue the Groq LLM agent to ensure `/api/scan` finishes in under 10 seconds.
4. Refactor `SupplyChainGraph` to use `await` with the Motor async DB client.
