/**
 * App.jsx
 * Root component — connects WebSocket and composes the dashboard.
 */

import { useState } from 'react';
import useWebSocket from './hooks/useWebSocket';
import MapView from './components/MapView';
import AlertPanel from './components/AlertPanel';
import ShipmentSearch from './components/ShipmentSearch';
import CascadeDebt from './components/CascadeDebt';
import RiskHorizon from './components/RiskHorizon';
import AgentLog from './components/AgentLog';

export default function App() {
  const { connected, data } = useWebSocket();
  const [selectedShipment, setSelectedShipment] = useState(null);

  const alerts = data?.alerts || [];
  const weather = data?.weather || [];
  const network = data?.network || { nodes: 0, edges: 0, shipments: 0 };
  const timestamp = data?.timestamp;
  const networkHealth = data?.network_health ?? null;

  const healthColor = networkHealth !== null
    ? networkHealth >= 80 ? 'live' : networkHealth >= 50 ? 'warning' : 'critical'
    : 'warning';

  return (
    <div className="app-layout">
      {/* ── Map Area ── */}
      <div className="map-container">
        {/* Top Bar */}
        <div className="top-bar">
          <div className="logo">
            <div className="logo-icon">N</div>
            <div className="logo-text">Nerve</div>
          </div>
          <div className="status-badges">
            <div className="status-badge">
              <div className={`dot ${connected ? 'live' : 'warning'}`} />
              {connected ? 'Live' : 'Reconnecting...'}
            </div>
            {networkHealth !== null && (
              <div className={`status-badge health-badge ${healthColor}`}>
                <span className="health-icon">♥</span>
                Health <span className="health-value">{networkHealth}</span>
              </div>
            )}
            {alerts.length > 0 && (
              <div className="status-badge">
                <div className="dot warning" />
                {alerts.length} Alert{alerts.length !== 1 ? 's' : ''}
              </div>
            )}
          </div>
        </div>

        {/* Leaflet Map */}
        <MapView
          network={network}
          alerts={alerts}
          weather={weather}
          selectedShipment={selectedShipment}
        />

        {/* Network Stats */}
        <div className="network-stats">
          <div className="stat-chip">
            Nodes <span className="stat-value">{network.nodes}</span>
          </div>
          <div className="stat-chip">
            Routes <span className="stat-value">{network.edges}</span>
          </div>
          <div className="stat-chip">
            Shipments <span className="stat-value">{network.shipments}</span>
          </div>
        </div>

        {/* Analytics Left Sidebar */}
        <div className="analytics-sidebar">
          <CascadeDebt debtData={data?.cascade_debt || []} />
          <RiskHorizon riskData={data?.risk_horizon || []} />
        </div>

        {/* Agent Terminal Bottom */}
        <AgentLog logs={data?.agent_logs || []} />

        {/* WS Connection */}
        <div className={`connection-status ${connected ? 'connected' : 'disconnected'}`}>
          <div className="ws-dot" />
          {connected ? 'WebSocket Connected' : 'Disconnected'}
        </div>
      </div>

      {/* ── Alert Sidebar ── */}
      <div className="sidebar-container">
        <ShipmentSearch onResult={setSelectedShipment} />
        <AlertPanel
          alerts={alerts}
          weather={weather}
          timestamp={timestamp}
        />
      </div>
    </div>
  );
}
