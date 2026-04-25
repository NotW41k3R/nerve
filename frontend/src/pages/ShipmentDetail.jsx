/**
 * ShipmentDetail.jsx
 * Full-page shipment detail view with focused map, comprehensive data,
 * reroute history, ETA breakdown, and risk analysis.
 */

import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  MapContainer,
  TileLayer,
  CircleMarker,
  Polyline,
  Popup,
  useMap,
  ZoomControl,
} from 'react-leaflet';
import 'leaflet/dist/leaflet.css';

const TILE_URL_DARK = 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png';
const TILE_URL_LIGHT = 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png';
const TILE_ATTR = '&copy; <a href="https://carto.com/">CARTO</a>';

const NODE_COLORS = {
  factory: '#8b5cf6',
  port: '#3b82f6',
  warehouse: '#10b981',
  distribution_center: '#06b6d4',
  retail_hub: '#f59e0b',
};

const TRANSPORT_ICONS = {
  sea: '🚢',
  truck: '🚛',
  rail: '🚂',
  air: '✈️',
  unknown: '📦',
};

/* Auto-fit map to route bounds */
function FitRouteBounds({ coords }) {
  const map = useMap();
  useEffect(() => {
    if (coords.length > 0) {
      map.fitBounds(coords, { padding: [80, 80], maxZoom: 6 });
    }
  }, [coords, map]);
  return null;
}

/* Format hours into readable string */
function formatDuration(hrs) {
  if (hrs < 24) return `${Math.round(hrs)}h`;
  const days = Math.floor(hrs / 24);
  const rem = Math.round(hrs % 24);
  return rem > 0 ? `${days}d ${rem}h` : `${days}d`;
}

export default function ShipmentDetail() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTheme, setActiveTheme] = useState(() => localStorage.getItem('nerve_theme') || 'default');

  useEffect(() => {
    const handleThemeChange = () => setActiveTheme(localStorage.getItem('nerve_theme') || 'default');
    window.addEventListener('theme_changed', handleThemeChange);
    return () => window.removeEventListener('theme_changed', handleThemeChange);
  }, []);

  const isLightMode = activeTheme === 'sakura-pro' || activeTheme === 'orchid-data';
  const currentTileUrl = isLightMode ? TILE_URL_LIGHT : TILE_URL_DARK;

  useEffect(() => {
    setLoading(true);
    setError('');
    fetch(`http://localhost:8000/api/shipments/${id}/detail`)
      .then((r) => {
        if (!r.ok) throw new Error(r.status === 404 ? 'Shipment not found' : 'Fetch failed');
        return r.json();
      })
      .then((d) => setData(d))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <div className="sd-loading">
        <div className="loading-ring" />
        <p>Loading shipment {id}...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="sd-loading">
        <p className="sd-error-text">❌ {error}</p>
        <Link to="/" className="sd-back-link">← Back to Dashboard</Link>
      </div>
    );
  }

  const { shipment, node_details, route_edges, eta_breakdown, total_transit_hrs,
          route_alerts, reroute_history, avoided_nodes, risk_score } = data;

  const planned = shipment.planned_route || [];
  const routeTaken = shipment.route_taken || [];
  const currentNode = shipment.current_node;
  const currentIdx = planned.indexOf(currentNode);
  const alertNodeIds = new Set((route_alerts || []).map(a => a.node_id));

  /* Build map coordinates */
  const allMapNodes = [...new Set([...planned, ...avoided_nodes])];
  const mapCoords = allMapNodes
    .map(nid => node_details[nid])
    .filter(Boolean)
    .map(n => [n.location.lat, n.location.lng]);

  /* Build polyline segments */
  const pastCoords = [];
  const futureCoords = [];
  for (let i = 0; i < planned.length; i++) {
    const n = node_details[planned[i]];
    if (!n) continue;
    const pt = [n.location.lat, n.location.lng];
    if (i <= currentIdx) pastCoords.push(pt);
    if (i >= currentIdx) futureCoords.push(pt);
  }

  /* Progress percentage */
  const progressPct = planned.length > 1
    ? Math.round((currentIdx / (planned.length - 1)) * 100)
    : 0;

  /* Status colors */
  const statusColor = {
    in_transit: 'var(--accent-blue)',
    delayed: 'var(--accent-amber)',
    delivered: 'var(--accent-emerald)',
    processing: 'var(--text-muted)',
  }[shipment.status] || 'var(--text-muted)';

  const riskColor = risk_score >= 60 ? 'var(--severity-critical)'
                  : risk_score >= 30 ? 'var(--severity-high)'
                  : risk_score >= 10 ? 'var(--accent-blue)'
                  : 'var(--accent-emerald)';

  return (
    <div className="sd-page">
      {/* ── Top Navigation ── */}
      <div className="sd-topnav">
        <Link to="/" className="sd-back-link">← Dashboard</Link>
        <div className="sd-topnav-title">
          <span className="sd-topnav-id">{shipment.id}</span>
          <span className="sd-topnav-sep">·</span>
          <span className="sd-topnav-cargo">{shipment.cargo_type?.replace(/_/g, ' ')}</span>
        </div>
        <div className="sd-topnav-badges">
          <span className={`sd-status-badge sd-status-${shipment.status}`}>
            {shipment.status?.replace('_', ' ')}
          </span>
          <span className={`sd-priority-badge sd-priority-${shipment.priority}`}>
            {shipment.priority}
          </span>
        </div>
      </div>

      <div className="sd-content">
        {/* ── Left: Map + Route ── */}
        <div className="sd-left">
          {/* Map */}
          <div className="sd-map-wrapper">
            <MapContainer
              center={[20, 40]}
              zoom={3}
              minZoom={2}
              maxZoom={10}
              zoomControl={false}
              attributionControl={false}
              style={{ height: '100%', width: '100%', borderRadius: '12px' }}
            >
              <TileLayer url={currentTileUrl} attribution={TILE_ATTR} />
              <ZoomControl position="topright" />
              {mapCoords.length > 0 && <FitRouteBounds coords={mapCoords} />}

              {/* Past route (green solid) */}
              {pastCoords.length > 1 && (
                <Polyline
                  positions={pastCoords}
                  pathOptions={{ color: '#10b981', weight: 4, opacity: 0.9 }}
                />
              )}
              {/* Future route (blue dashed) */}
              {futureCoords.length > 1 && (
                <Polyline
                  positions={futureCoords}
                  pathOptions={{ color: '#3b82f6', weight: 4, dashArray: '10 8', opacity: 0.9 }}
                />
              )}

              {/* Route nodes */}
              {planned.map((nid, i) => {
                const n = node_details[nid];
                if (!n) return null;
                const isCurrent = nid === currentNode;
                const isPast = i < currentIdx;
                const isAlerted = alertNodeIds.has(nid);
                const color = isCurrent ? '#3b82f6'
                            : isPast ? '#10b981'
                            : isAlerted ? '#ef4444'
                            : NODE_COLORS[n.type] || '#64748b';
                const radius = isCurrent ? 12 : 8;

                return (
                  <CircleMarker
                    key={nid}
                    center={[n.location.lat, n.location.lng]}
                    radius={radius}
                    pathOptions={{
                      fillColor: color,
                      fillOpacity: 0.9,
                      color: isCurrent ? '#fff' : 'rgba(255,255,255,0.2)',
                      weight: isCurrent ? 3 : 1,
                    }}
                  >
                    <Popup>
                      <div className="node-popup">
                        <h3>{n.id} — {n.name}</h3>
                        <div className="popup-type">{n.type?.replace('_', ' ')}</div>
                        <div className="popup-row"><span>Status</span><span>{n.status}</span></div>
                        <div className="popup-row"><span>Risk</span><span>{n.risk_level}</span></div>
                        <div className="popup-row"><span>Load</span><span>{n.current_load}/{n.capacity}</span></div>
                      </div>
                    </Popup>
                  </CircleMarker>
                );
              })}

              {/* Avoided nodes (red markers) */}
              {avoided_nodes.map(nid => {
                const n = node_details[nid];
                if (!n) return null;
                return (
                  <CircleMarker
                    key={`avoided-${nid}`}
                    center={[n.location.lat, n.location.lng]}
                    radius={10}
                    pathOptions={{
                      fillColor: '#ef4444',
                      fillOpacity: 0.7,
                      color: '#ef4444',
                      weight: 3,
                      dashArray: '4 4',
                    }}
                  >
                    <Popup>
                      <div className="node-popup">
                        <h3>⚠ {n.id} — {n.name}</h3>
                        <div className="popup-type" style={{color: '#ef4444'}}>Avoided — Rerouted</div>
                        <div className="popup-row"><span>Status</span><span>{n.status}</span></div>
                        <div className="popup-row"><span>Risk</span><span>{n.risk_level}</span></div>
                      </div>
                    </Popup>
                  </CircleMarker>
                );
              })}
            </MapContainer>
          </div>

          {/* Route Timeline */}
          <div className="sd-card">
            <div className="sd-card-header">
              <h3>Route Progress</h3>
              <span className="sd-progress-pct" style={{color: statusColor}}>{progressPct}%</span>
            </div>
            <div className="sd-progress-bar">
              <div className="sd-progress-fill" style={{ width: `${progressPct}%`, background: statusColor }} />
            </div>
            <div className="sd-route-timeline">
              {planned.map((nid, i) => {
                const n = node_details[nid];
                const isCurrent = nid === currentNode;
                const isPast = i < currentIdx;
                const isAlerted = alertNodeIds.has(nid);
                const dotClass = isCurrent ? 'current' : isPast ? 'past' : 'future';

                return (
                  <div key={nid} className="sd-route-step">
                    <div className={`sd-route-dot ${dotClass} ${isAlerted ? 'alerted' : ''}`} />
                    {i < planned.length - 1 && <div className={`sd-route-connector ${isPast || isCurrent ? 'done' : ''}`} />}
                    <div className="sd-route-info">
                      <span className="sd-route-nid">{nid}</span>
                      <span className="sd-route-name">{n?.name || nid}</span>
                      {isCurrent && <span className="sd-route-here">📍 Current</span>}
                      {i === 0 && <span className="sd-route-tag origin">Origin</span>}
                      {i === planned.length - 1 && <span className="sd-route-tag dest">Destination</span>}
                      {isAlerted && <span className="sd-route-tag alert">⚠ Alert</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* ── Right: Data Panels ── */}
        <div className="sd-right">

          {/* Cargo & Logistics */}
          <div className="sd-card">
            <h3 className="sd-card-header">Cargo & Logistics</h3>
            <div className="sd-grid-2">
              <div className="sd-stat">
                <span className="sd-stat-label">Origin</span>
                <span className="sd-stat-value">{node_details[shipment.origin]?.name || shipment.origin}</span>
              </div>
              <div className="sd-stat">
                <span className="sd-stat-label">Destination</span>
                <span className="sd-stat-value">{node_details[shipment.destination]?.name || shipment.destination}</span>
              </div>
              <div className="sd-stat">
                <span className="sd-stat-label">Cargo Type</span>
                <span className="sd-stat-value">{shipment.cargo_type?.replace(/_/g, ' ')}</span>
              </div>
              <div className="sd-stat">
                <span className="sd-stat-label">Weight</span>
                <span className="sd-stat-value">{(shipment.weight_kg / 1000).toFixed(1)} tons</span>
              </div>
              <div className="sd-stat">
                <span className="sd-stat-label">Departed</span>
                <span className="sd-stat-value">{new Date(shipment.departure_time).toLocaleDateString()}</span>
              </div>
              <div className="sd-stat">
                <span className="sd-stat-label">Est. Arrival</span>
                <span className="sd-stat-value">{new Date(shipment.estimated_arrival).toLocaleDateString()}</span>
              </div>
            </div>
          </div>

          {/* Risk Assessment */}
          <div className="sd-card">
            <h3 className="sd-card-header">Risk Assessment</h3>
            <div className="sd-risk-meter">
              <div className="sd-risk-bar">
                <div
                  className="sd-risk-fill"
                  style={{ width: `${risk_score}%`, background: riskColor }}
                />
              </div>
              <div className="sd-risk-score" style={{ color: riskColor }}>
                {risk_score}
                <span className="sd-risk-label">/100</span>
              </div>
            </div>
            {route_alerts.length > 0 ? (
              <div className="sd-alert-list">
                {route_alerts.map((a, i) => (
                  <div key={i} className={`sd-alert-item severity-${a.severity}`}>
                    <span className={`sd-alert-sev ${a.severity}`}>{a.severity}</span>
                    <span className="sd-alert-node">{a.node_name}</span>
                    <span className="sd-alert-delay">+{a.estimated_delay_hrs}h</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="sd-muted">No active alerts on this route.</p>
            )}
          </div>

          {/* ETA Breakdown */}
          <div className="sd-card">
            <div className="sd-card-header">
              <h3>ETA Breakdown</h3>
              <span className="sd-total-time">{formatDuration(total_transit_hrs)} total</span>
            </div>
            <div className="sd-eta-table">
              <div className="sd-eta-head">
                <span>Leg</span>
                <span>Mode</span>
                <span>Transit</span>
                <span>Processing</span>
                <span>Cumulative</span>
              </div>
              {eta_breakdown.map((leg, i) => (
                <div key={i} className="sd-eta-row">
                  <span className="sd-eta-leg">{leg.from} → {leg.to}</span>
                  <span className="sd-eta-mode">{TRANSPORT_ICONS[leg.transport_mode]} {leg.transport_mode}</span>
                  <span>{formatDuration(leg.transit_hrs)}</span>
                  <span>{leg.processing_hrs}h</span>
                  <span className="sd-eta-cum">{formatDuration(leg.cumulative_hrs)}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Route Edges Detail */}
          <div className="sd-card">
            <h3 className="sd-card-header">Route Segments</h3>
            <div className="sd-segments">
              {route_edges.map((edge, i) => (
                <div key={i} className="sd-segment">
                  <div className="sd-segment-header">
                    <span className="sd-segment-mode">{TRANSPORT_ICONS[edge.transport_mode]}</span>
                    <span className="sd-segment-leg">{edge.from} → {edge.to}</span>
                    <span className="sd-segment-id">{edge.id}</span>
                  </div>
                  <div className="sd-segment-stats">
                    <span>{edge.distance_km.toLocaleString()} km</span>
                    <span>{formatDuration(edge.base_transit_time_hrs)}</span>
                    <span>${edge.cost_per_unit}/unit</span>
                    <span className={edge.risk_factor >= 0.1 ? 'sd-risk-high' : ''}>
                      Risk: {(edge.risk_factor * 100).toFixed(0)}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Reroute History */}
          <div className="sd-card">
            <div className="sd-card-header">
              <h3>Reroute History</h3>
              {reroute_history.length > 0 && (
                <span className="sd-reroute-count">{reroute_history.length}</span>
              )}
            </div>
            {reroute_history.length > 0 ? (
              <div className="sd-reroute-list">
                {reroute_history.map((entry, i) => (
                  <div key={i} className="sd-reroute-entry">
                    <div className="sd-reroute-time">
                      {new Date(entry.timestamp).toLocaleTimeString([], { hour12: false })}
                    </div>
                    <div className="sd-reroute-body">
                      <div className="sd-reroute-reason">{entry.reason}</div>
                      <div className="sd-reroute-paths">
                        <div className="sd-reroute-path old">
                          <span className="sd-reroute-label">Old:</span>
                          <span>{entry.old_route?.join(' → ')}</span>
                        </div>
                        <div className="sd-reroute-path new">
                          <span className="sd-reroute-label">New:</span>
                          <span>{entry.new_route?.join(' → ')}</span>
                        </div>
                      </div>
                      {entry.avoided_nodes?.length > 0 && (
                        <div className="sd-reroute-avoided">
                          Avoided: {entry.avoided_nodes.join(', ')}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="sd-muted">No reroutes have been applied to this shipment.</p>
            )}
          </div>

          {/* Disruptions from mock_data */}
          {shipment.disruptions?.length > 0 && (
            <div className="sd-card">
              <h3 className="sd-card-header">Known Disruptions</h3>
              {shipment.disruptions.map((d, i) => (
                <div key={i} className="sd-disruption-item">
                  <div className="sd-disruption-head">
                    <span>{d.type?.replace('_', ' ')}</span>
                    <span className="sd-disruption-delay">+{d.delay_hrs}h</span>
                  </div>
                  <div className="sd-disruption-desc">{d.description}</div>
                  <div className="sd-disruption-node">Node: {d.node}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
