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
import ThemeSelector from './components/ThemeSelector';
import ToastContainer, { useToast } from './components/Toast';

/**
 * Compute a 4-point risk horizon for a specific shipment
 */
function computeShipmentRiskHorizon(shipment, alerts) {
  if (!shipment) return null;
  const planned = shipment.planned_route || [];
  const currIdx = planned.indexOf(shipment.current_node);
  const remaining = currIdx >= 0 ? planned.slice(currIdx) : planned;
  const disruptedIds = new Set((alerts || []).map(a => a.node_id));
  const disruptedCount = remaining.filter(n => disruptedIds.has(n)).length;
  const statusRisk = { delayed: 65, in_transit: 20, processing: 10, delivered: 0 }[shipment.status] ?? 15;
  const priorityMult = { critical: 1.4, high: 1.2, medium: 1.0, low: 0.8 }[shipment.priority?.toLowerCase()] ?? 1.0;
  const knownDisruptionRisk = (shipment.disruptions?.length || 0) * 12;
  const liveRouteRisk = disruptedCount * 18;
  const nowRisk = Math.min(100, Math.round((statusRisk + knownDisruptionRisk + liveRouteRisk) * priorityMult));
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

/* ── Maximize Modal Wrapper ─────────────────────────────── */
function MaximizeModal({ title, icon, onClose, children }) {
  return (
    <div className="fullscreen-modal-overlay" onClick={onClose}>
      <div className="fullscreen-modal-content panel-maximize" onClick={e => e.stopPropagation()}>
        <div className="fmodal-header">
          <div className="fmodal-title-row">
            {icon && <span className="fmodal-icon">{icon}</span>}
            <h2>{title}</h2>
          </div>
          <button className="fmodal-close" onClick={onClose}>✕</button>
        </div>
        <div className="fmodal-body panel-maximize-body">
          {children}
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const { connected, data } = useWebSocket();
  const [selectedShipment, setSelectedShipment] = useState(null);
  const [isInitialLoad, setIsInitialLoad] = useState(true);
  const { toasts, addToast } = useToast();

  // Which left-panel tab is maximized (null = none)
  const [maximizedTab, setMaximizedTab] = useState(null);

  const alerts       = data?.alerts        || [];
  const weather      = data?.weather       || [];
  const network      = data?.network       || { nodes: 0, edges: 0, shipments: 0 };
  const timestamp    = data?.timestamp;
  const networkHealth = data?.network_health ?? null;
  const agentLogs    = data?.agent_logs    || [];

  const shipmentRisk = useMemo(
    () => computeShipmentRiskHorizon(selectedShipment, alerts),
    [selectedShipment, alerts]
  );

  const activeRiskData    = shipmentRisk ?? (data?.risk_horizon || []);
  const riskForShipment   = !!shipmentRisk;

  useEffect(() => {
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

  const openTab = (tab) => setMaximizedTab(tab);
  const closeTab = () => setMaximizedTab(null);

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

        {/* Analytics Left Sidebar — floating tabs (Cascade + Risk) */}
        <div className="analytics-sidebar">
          <div
            className="sidebar-tab-float"
            onClick={() => openTab('cascade')}
            title="Click to expand"
          >
            <CascadeDebt debtData={data?.cascade_debt || []} compact />
          </div>

          <div
            className="sidebar-tab-float"
            onClick={() => openTab('risk')}
            title="Click to expand"
          >
            <RiskHorizon
              riskData={activeRiskData}
              shipment={riskForShipment ? selectedShipment : null}
            />
          </div>
        </div>

        {/* Agent Control — original bottom bar position, click to maximize */}
        <div
          className="agent-terminal-bottom-bar"
          onClick={() => openTab('agent')}
          title="Click to expand"
        >
          <AgentLog logs={agentLogs} compact />
        </div>

        {/* Top Right Controls */}
        <div className="top-right-controls" style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          <ThemeSelector />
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

      {/* ── Maximize Modals for left-panel tabs ── */}
      {maximizedTab === 'cascade' && (
        <MaximizeModal title="Cascade Debt Leaderboard" icon="⚡" onClose={closeTab}>
          <CascadeDebt debtData={data?.cascade_debt || []} />
        </MaximizeModal>
      )}
      {maximizedTab === 'risk' && (
        <MaximizeModal title="Risk Horizon Forecast" icon="📈" onClose={closeTab}>
          <RiskHorizon
            riskData={activeRiskData}
            shipment={riskForShipment ? selectedShipment : null}
          />
        </MaximizeModal>
      )}
      {maximizedTab === 'agent' && (
        <MaximizeModal title="Agent Control Logic" icon="🤖" onClose={closeTab}>
          <AgentLog logs={agentLogs} forceExpanded />
        </MaximizeModal>
      )}
    </div>
  );
}
