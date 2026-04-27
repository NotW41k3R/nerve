# Backend Hosting Roadmap: Render / Google Cloud

To successfully deploy the Nerve backend as a **persistent web service** on Render or Google Cloud (Cloud Run/Compute Engine), we must pivot away from the constraints of Serverless (Vercel) and prepare the application for a long-running, autonomous environment.

Here is a checklist of the architectural problems that must be solved before deployment:

## 1. Port Binding (CRITICAL)
**Problem:** Currently, `main.py` is hardcoded to run on port `8000` via `uvicorn.run(app, host="0.0.0.0", port=8000)`. Cloud providers (Render, GCP, Heroku) dynamically assign a port and inject it via the `PORT` environment variable. If the app binds to `8000` instead of the injected port, the deployment will fail health checks and crash.
**Fix:** Update the startup script to read the environment variable:
```python
port = int(os.environ.get("PORT", 8000))
uvicorn.run(app, host="0.0.0.0", port=port)
```

## 2. Restoring the Autonomous Scan Loop
**Problem:** We previously removed the `scan_loop()` background task because Vercel doesn't support background processes. Since Render/GCP *do* support them, we need to turn the brain back on.
**Fix:** Re-introduce the `asyncio.create_task(scan_loop())` inside the FastAPI `lifespan` context manager. This will allow the backend to independently pull weather feeds, run AI analysis, and push WebSocket updates without requiring the frontend to click "Run Scan".

## 3. WebSockets & Connection Drops
**Problem:** The frontend `WebSocketContext.jsx` connects to `ws://localhost:8000`. In production, this must dynamically switch to `wss://<your-render-url>`. Additionally, cloud load balancers will drop idle WebSocket connections after 30-60 seconds.
**Fix:** 
- Implement a ping/pong heartbeat mechanism in the WebSocket connection to keep the tunnel alive.
- Update the frontend to gracefully handle disconnects and auto-reconnect to the `wss://` endpoint.

## 4. AI Rate Limiting & Loop Intervals
**Problem:** Groq's LLM API imposes strict rate limits (`429 Too Many Requests`). If we restore an infinite background loop that triggers the LLM every 10 seconds, the system will immediately be banned or throttled, breaking the orchestration.
**Fix:** 
- Increase the loop interval (e.g., scan every 60 seconds instead of 10).
- Implement intelligent skipping: only trigger the LLM if the weather feed actually detects a change since the last scan.

## 5. Free-Tier Sleep Constraints (Render Specific)
**Problem:** If you use Render's Free Tier, the server goes to sleep after 15 minutes of receiving no HTTP requests. If the server sleeps, the background autonomous loop dies, and the supply chain freezes until someone opens the dashboard again.
**Fix:** 
- **Option A:** Upgrade to Render's $7/mo tier (keeps it alive 24/7).
- **Option B:** Set up a free external ping service (like UptimeRobot or cron-job.org) to hit the `/api/agents/health` endpoint every 10 minutes to prevent the server from spinning down.

## 6. Secure CORS Configuration
**Problem:** FastAPI is currently configured to allow all origins (`allow_origins=["*"]`). While fine for a hackathon, this allows any website on the internet to connect to your backend and run expensive LLM scans on your Groq API key.
**Fix:** Lock down the CORS middleware to only accept requests from your exact Vercel frontend URL (e.g., `https://nerve-supply-chain.vercel.app`).

## 7. Global State and Horizontal Scaling (GCP Specific)
**Problem:** We currently store `weather_overrides` and `clients` (WebSocket connections) in global memory. If you deploy on Google Cloud Run and it scales to 2+ instances to handle heavy traffic, Instance A won't know about the WebSocket clients connected to Instance B.
**Fix:** For a hackathon, **restrict scaling to exactly 1 instance** (maximum concurrency). If true horizontal scaling is needed later, state must be moved to Redis (for Pub/Sub WebSockets) and MongoDB (for overrides).
