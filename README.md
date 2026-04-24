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
