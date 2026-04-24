# Nerve: Smart Supply Chain Monitor

This system provides real-time monitoring and disruption detection for a simulated supply chain network. It uses a graph-based representation of the network, fetches live weather data, detects anomalies that could lead to delays, and streams these alerts to a frontend dashboard via WebSockets.

## Backend Architecture

The backend is built with FastAPI and is structured into several key modules.

### `/backend/mock_data.json`

This file serves as the foundation of the simulation, containing the configuration for the entire supply chain network.

*   **`nodes` (20 items):** Represents physical locations like factories, ports, warehouses, and distribution centers. Each node has attributes such as:
    *   `id`, `name`, `type` (e.g., "port", "factory")
    *   `location` (latitude and longitude)
    *   `capacity`, `processing_time_hrs`, `current_load`
    *   `status` (e.g., "operational", "congested")
    *   `risk_level`
*   **`routes` (30 items):** Defines the connections between nodes.
    *   `id`, `from_node`, `to_node`
    *   `transport_mode` (truck, sea, rail, air)
    *   `distance_km`, `base_transit_time_hrs`, `cost_per_unit`
    *   `risk_factor`, `status`
*   **`shipments` (50 items):** Simulates cargo moving through the network.
    *   `id`, `origin`, `destination`, `current_node`
    *   `status` (in_transit, delayed, delivered, processing)
    *   `cargo_type`, `priority`
    *   `route_taken` (path traveled so far)
    *   `planned_route`
    *   `disruptions` (array of any current delays)

### `/backend/graph/supply_graph.py`

This module is responsible for loading the data from `mock_data.json` and representing it as a computational graph.

*   **`SupplyChainGraph` Class:**
    *   Uses the `networkx` library to build a `DiGraph` (Directed Graph).
    *   `_load()`: Reads the JSON file.
    *   `_add_nodes()`: Iterates through the JSON nodes, adding them to the NetworkX graph along with all their attributes (capacity, status, location, etc.).
    *   `_add_edges()`: Iterates through the routes, adding them as directed edges between nodes, storing attributes like distance, time, and transport mode.
    *   Provides utility functions like `summary()` and `print_summary()` to output a structured text report of the network's current state (node types, route modes, shipment statuses).

### `/backend/feeds/weather.py`

This module interacts with an external API to bring real-world conditions into the simulation.

*   **`NodeWeather` Dataclass:** A structure to hold weather data for a single location (temp, humidity, rain, wind, weather code, etc.).
*   **`WeatherFeed` Class:**
    *   Takes the list of nodes from the graph.
    *   `fetch_all()`: Iterates through every node. For each node, it uses its latitude and longitude to make a GET request to the free **Open-Meteo API** (`api.open-meteo.com/v1/forecast`).
    *   It extracts current conditions: `temperature_2m`, `relative_humidity_2m`, `precipitation`, `weather_code`, `wind_speed_10m`, and `wind_gusts_10m`.
    *   To respect API rate limits, it includes a small `time.sleep` delay between requests.
    *   Includes a helper to convert WMO numeric weather codes into human-readable strings (e.g., 95 -> "Thunderstorm").

### `/backend/ml/anomaly.py`

This is the core logic for detecting potential disruptions based on the fetched weather data.

*   **`DisruptionAlert` Dataclass:** Represents a generated warning (node, severity, list of reasons, and the weather data that triggered it, plus an estimated delay impact).
*   **`THRESHOLDS` Dictionary:** Defines the numerical boundaries for what constitutes a risk. For example, wind speeds are categorized into medium (>=40km/h), high (>=60km/h), and critical (>=80km/h). Each tier adds a specific estimated delay in hours. It defines thresholds for wind speed, wind gusts, precipitation, extreme heat, extreme cold, and severe weather codes.
*   **`AnomalyDetector` Class:**
    *   `evaluate(weather_data)`: Takes the dictionary of `NodeWeather` objects.
    *   Iterates through each node's weather.
    *   It checks every metric (wind, rain, temp) against the predefined `THRESHOLDS`. If a threshold is crossed, it determines the severity (Medium, High, Critical) and calculates an estimated delay penalty.
    *   If any metric exceeds safe limits for a node, a `DisruptionAlert` is created.
    *   Alerts are returned sorted by severity (Critical first).

### `/backend/main.py`

This is the FastAPI application that orchestrates the backend and serves data to the frontend.

*   **Initialization:** It instantiates the `SupplyChainGraph`, the `WeatherFeed` (passing it the graph nodes), and the `AnomalyDetector`.
*   **Background Task (`scan_loop`)**:
    *   Runs continuously while the server is alive.
    *   Every `SCAN_INTERVAL_SECONDS` (set to 10):
        1.  Calls `weather_feed.fetch_all()` to get the latest conditions (run in a separate thread to avoid blocking the async event loop).
        2.  Calls `detector.evaluate()` to check for anomalies.
        3.  Logs any generated alerts to the console.
        4.  Builds a comprehensive JSON payload containing the alerts, current weather summary for all nodes, and basic network stats.
        5.  Calls `broadcast()` to push this JSON payload to all currently connected WebSocket clients.
*   **WebSocket Endpoint (`/ws`)**:
    *   Accepts incoming WebSocket connections from the frontend dashboard.
    *   Maintains a set of active `clients`.
    *   Sends an immediate initial payload upon connection.
*   **REST Endpoints**: 
    *   `/api/network`, `/api/shipments`, `/api/alerts`: Provide basic system state for frontend initialization.
    *   `/api/shipments/{shipment_id}`: Returns exact transit history, current node, priority, and disruption details for a specific queried shipment.

## Frontend Dashboard

The frontend is a Vite + React application providing a rich, dark-themed interactive map interface to visualize the supply chain network.

### Visualizing the Data

*   **Interactive Carto Map (`MapView.jsx`)**: Uses `react-leaflet` to plot factories, ports, warehouses, hubs, and routes geographically. Features custom styling where disrupted nodes throb in red and alert popup panels offer real-time conditions.
*   **Live Disruption Stream (`AlertPanel.jsx`)**: A right-hand sidebar receiving WebSocket updates. It dynamically injects animated alert cards whenever weather conditions breach safety thresholds at any node.
*   **Shipment Search Engine (`ShipmentSearch.jsx`)**: Enables operators to track cargo in real-time. Typing an ID (like `S005`) calls the backend API and reveals:
    *   **Map Highlighting**: The specific route for that shipment is projected onto the globe. The journey completed so far renders as a thick green polyline, while the future intended path displays as a dashed blue line.
    *   **Route Progression Graph**: The sidebar replaces the alert list with a detailed, horizontally scrolling line graph. It maps out each transition node from Origin to Destination showing the exact live position (`Current`), visualizing exactly how far the cargo has traversed and where it's going next.

---

## Getting the Server Up and Running

The project requires Node.js/npm for the frontend and Python for the backend.

### 1. Start the Backend (FastAPI)

Open a terminal in the project root directory (`supply-chain-google-solution`).
It is assumed your Python virtual environment (`venv`) is correctly set up with the required dependencies (`fastapi`, `uvicorn[standard]`, `networkx`, `requests`).

Run the backend server:

```powershell
.\venv\Scripts\python.exe -m backend.main
```
*(If on Linux/Mac, the command would typically be `python -m backend.main` or `source venv/bin/activate && python -m backend.main`)*

You should see logs indicating the server is running on `http://0.0.0.0:8000` and the background scanner has started.

### 2. Start the Frontend (Vite + React)

Open a **separate** terminal and navigate to the frontend directory:

```powershell
cd frontend
```

Ensure frontend dependencies are installed (if not done already):
```powershell
npm install
```

Start the Vite development server:
```powershell
npm run dev
```

The terminal will output the local URL for the dashboard, typically:
`http://localhost:5173/`

### 3. View the Dashboard

Open your web browser and navigate to `http://localhost:5173/`. You should see the dark-themed map loading the nodes and routes. Within 10 seconds, the first WebSocket push will occur, and if any weather anomalies are detected based on the live Open-Meteo data, they will appear in the right-hand Disruption Alerts panel.

## 🛰️ System Flow
The engine operates on a continuous 10-second loop:
1. **Gather**: The system fetches live weather data for every geographic coordinate of the 20 nodes in the network.
2. **Analyze**: The raw data is passed through anomaly detection and risk modeling scripts to identify immediate and future threats.
3. **Execute (Agents)**: A sequential multi-agent pipeline (Scout -> Mapper -> Optimizer -> Communicator) evaluates every shipment. If a threat is critical, the system mathematically calculates a priority-weighted alternative route.
4. **Stream**: The updated network state, disruption alerts, and agent logic are pushed via WebSockets to a React-based dashboard for instant visibility.

---

## 🏗️ Sectors of Operation

### 1. Information Gathering
The system builds a digital twin of the supply chain using graph theory and live external feeds.
* **Network Topology**: A directed graph representing hubs, ports, and warehouses.
* **External Feeds**: Real-time environmental tracking via open APIs.

### 2. Processing & Analytics
Transforming raw metrics into logistical insights.
* **Disruption Detection**: Threshold-based evaluation of wind, rain, and temperature.
* **Fragility Modeling**: Calculating "Cascade Debt" to identify which nodes would cause the biggest network failure if disrupted.
* **Forecasting**: Risk probability curves projected over a 72-hour horizon.

### 3. Agent-Led Optimization
Instead of just alerting humans, the system uses "Logistics Agents" to solve problems.
* **Dynamic Weighting**: Routing is not static. Costs are calculated per shipment based on priority (e.g., Critical shipments prioritize **Time**, while Low priority shipments prioritize **Expense**).
* **Pathfinding**: Using Dijkstra and Yen’s K-Shortest Path algorithms to circumvent blocked routes.

### 4. Live Distribution
FastAPI serves as the orchestration hub, maintaining a low-latency pipe to the browser to ensure the map and terminal logs feel alive.

---

## 📂 Backend File Breakdown

### Root Modules
* **`main.py`**: The entry point. Manages the FastAPI server, WebSocket connections, and the background `scan_loop` that triggers the entire engine.
* **`mock_data.json`**: The ground truth file. Contains the initial 20 nodes, 30 routes, and 50 shipments.

### `agents/` (The Logic Core)
* **`orchestrator.py`**: The "Brain". Coordinates the hand-off between all other agents.
* **`scout.py`**: Monitors alerts and filters out noise, escalating only severe threats.
* **`mapper.py`**: Performs geometric path-collision detection. It finds every shipment whose future route intersects with a disrupted node.
* **`optimizer.py`**: The mathematician. Implements the **Dynamic Cost Function** to find the 3 best workaround routes.
* **`communicator.py`**: Translates internal IDs and path arrays into human-readable success messages.

### `feeds/` (Data Ingestion)
* **`weather.py`**: Interfaces with the **Open-Meteo API**. Fetches wind speed, gusts, precipitation, and temperature without requiring an API key.

### `graph/` (Network Modeling)
* **`supply_graph.py`**: Uses **NetworkX** to load `mock_data.json` into a computational graph where nodes carry capacity and status attributes.
* **`cascade_model.py`**: Calculates the **R0 Contagion Score** (Cascade Debt) using betweenness centrality and load utilization.

### `ml/` (Predictive Models)
* **`anomaly.py`**: Defines the severity thresholds for what constitutes a "disruption" across different environmental factors.
* **`risk_horizon.py`**: Generates a 6h/24h/72h probability forecast for network-wide failure.

---

## 📝 Remaining Implementation (Roadmap)
Based on the project's [ideation.md](ideation.md), the following features are planned for future versions:

- [ ] **News Ingestion (`feeds/news.py`)**: Integration with GDELT or NewsAPI to detect social/political disruptions (strikes, protests).
- [ ] **Dynamic Movement (`feeds/mock_ships.py`)**: Logic to automatically advance ship positions along their planned routes over time.
- [ ] **Advanced ML**: Transitioning the threshold-based `anomaly.py` to a trained **Isolation Forest** model for statistical outlier detection.
- [ ] **LLM Integration**: Replacing standard Python agent logic with **LangGraph + Groq (Llama 3.3)** for natural language reasoning and more complex decision-making.
- [ ] **Persistence**: Moving from in-memory JSON to a **SQLite + Redis** stack for long-term data storage and state management.
