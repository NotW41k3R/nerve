/**
 * App.jsx
 * Root component — connects WebSocket, manages global state, and composes the dashboard.
 */

import { useState, useEffect, useMemo } from 'react';
import useWebSocket from './hooks/useWebSocket';
import MapView from './components/MapView';
import AlertPanel from './components/AlertPanel';
import ShipmentSearch from './components/ShipmentSearch';
import CascadeDebt from './components/CascadeDebt';
import RiskHorizon from './components/RiskHorizon';
import AgentLog from './components/AgentLog';
import DisruptionGenerator from './components/DisruptionGenerator';
import BookingEngine from './components/BookingEngine';
import ToastContainer, { useToast } from './components/Toast';

/**
 * Compute a 4-point risk horizon for a specific shipment
 * using only data already available in the frontend.
 * Returns [{time, probability}, ...] matching the global WS format.
 */
function computeShipmentRiskHorizon(shipment, alerts) {
  if (!shipment) return null;

  // Remaining nodes from current position onward
  const planned = shipment.planned_route || [];
  const currIdx = planned.indexOf(shipment.current_node);
  const remaining = currIdx >= 0 ? planned.slice(currIdx) : planned;

  // How many remaining nodes are actively disrupted right now?
  const disruptedIds = new Set((alerts || []).map(a => a.node_id));
  const disruptedCount = remaining.filter(n => disruptedIds.has(n)).length;

  // Base risk from shipment status
  const statusRisk = {
    delayed:     65,
    in_transit:  20,
    processing:  10,
    delivered:    0,
  }[shipment.status] ?? 15;

  // Priority multiplier
  const priorityMult = {
    critical: 1.4,
    high:     1.2,
    medium:   1.0,
    low:      0.8,
  }[shipment.priority?.toLowerCase()] ?? 1.0;

  // Extra risk from known disruptions already on shipment
  const knownDisruptionRisk = (shipment.disruptions?.length || 0) * 12;

  // Extra risk from live alert nodes on remaining route
  const liveRouteRisk = disruptedCount * 18;

  const nowRisk = Math.min(100, Math.round(
    (statusRisk + knownDisruptionRisk + liveRouteRisk) * priorityMult
  ));

  // 4-point forecast curve: risk typically peaks then tapers
  const p6h  = Math.min(100, Math.round(nowRisk * 1.10));
  const p24h = Math.min(100, Math.round(nowRisk * 0.80));
  const p72h = Math.min(100, Math.round(nowRisk * 0.55));

  return [
    { time: 'Now',  probability: nowRisk },
    { time: '+6h',  probability: p6h  },
    { time: '+24h', probability: p24h },
    { time: '+72h', probability: p72h },
  ];
}

export default function App() {
  const { connected, data } = useWebSocket();
  const [selectedShipment, setSelectedShipment] = useState(null);
  const [isInitialLoad, setIsInitialLoad] = useState(true);
  const { toasts, addToast } = useToast();

  const alerts       = data?.alerts        || [];
  const weather      = data?.weather       || [];
  const network      = data?.network       || { nodes: 0, edges: 0, shipments: 0 };
  const timestamp    = data?.timestamp;
  const networkHealth = data?.network_health ?? null;
  const agentLogs    = data?.agent_logs    || [];

  // Compute per-shipment risk when a shipment is selected
  const shipmentRisk = useMemo(
    () => computeShipmentRiskHorizon(selectedShipment, alerts),
    [selectedShipment, alerts]
  );

  // Risk Horizon: use shipment-specific curve if available, else global WS data
  const activeRiskData    = shipmentRisk ?? (data?.risk_horizon || []);
  const riskForShipment   = !!shipmentRisk;

  // Dismiss loading overlay: on first WS data OR after 5s timeout (backend offline)
  useEffect(() => {
    // Timeout fallback — don't block UI if backend is down
    const timeout = setTimeout(() => setIsInitialLoad(false), 5000);
    if (data && isInitialLoad) {
      clearTimeout(timeout);
      const t = setTimeout(() => setIsInitialLoad(false), 400);
      return () => { clearTimeout(t); clearTimeout(timeout); };
    }
    return () => clearTimeout(timeout);
  }, [data, isInitialLoad]);

  const healthColor = networkHealth === null
    ? 'warning'
    : networkHealth >= 80 ? 'live' : networkHealth >= 50 ? 'warning' : 'critical';

  return (
    <div className="app-layout">

      {/* ── Initial Loading Overlay ── */}
      {isInitialLoad && (
        <div className="loading-overlay">
          <div className="loading-content">
            <div className="loading-logo">
              <div className="loading-logo-icon">N</div>
              <div className="loading-logo-text">Nerve</div>
            </div>
            <div className="loading-ring" />
            <p className="loading-msg">Connecting to network...</p>
          </div>
        </div>
      )}

      {/* ── Toast Notifications ── */}
      <ToastContainer toasts={toasts} />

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

          {/* Network stats — moved into top bar to avoid map overlap */}
          <div className="network-stats-inline">
            <div className="stat-chip-sm">
              <span className="stat-label-sm">Nodes</span>
              <span className="stat-value-sm">{network.nodes}</span>
            </div>
            <div className="stat-chip-sm">
              <span className="stat-label-sm">Routes</span>
              <span className="stat-value-sm">{network.edges}</span>
            </div>
            <div className="stat-chip-sm">
              <span className="stat-label-sm">Shipments</span>
              <span className="stat-value-sm">{network.shipments}</span>
            </div>
          </div>
        </div>

        {/* Leaflet Map */}
        <MapView
          network={network}
          alerts={alerts}
          weather={weather}
          selectedShipment={selectedShipment}
        />

        {/* Analytics Left Sidebar */}
        <div className="analytics-sidebar">
          <CascadeDebt debtData={data?.cascade_debt || []} />
          <RiskHorizon
            riskData={activeRiskData}
            shipment={riskForShipment ? selectedShipment : null}
          />
        </div>

        {/* Agent Terminal (collapsible) */}
        <AgentLog logs={agentLogs} />

        {/* Top Right Controls */}
        <div className="top-right-controls">
          <BookingEngine onToast={addToast} />
          <DisruptionGenerator onToast={addToast} />
        </div>
      </div>

      {/* ── Alert Sidebar ── */}
      <div className="sidebar-container">
        <ShipmentSearch
          onResult={setSelectedShipment}
          agentLogs={agentLogs}
        />
        <AlertPanel
          alerts={alerts}
          weather={weather}
          timestamp={timestamp}
          connected={connected}
        />
      </div>
    </div>
  );
}
