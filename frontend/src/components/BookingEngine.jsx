/**
 * BookingEngine.jsx
 * Multi-step modal for booking new shipments with AI-powered auto-routing.
 *
 * Step 1: Configure — select origin, destination, cargo, priority, weight
 * Step 2: Route Preview — view the computed optimal route + alternatives
 * Step 3: Confirmation — shipment booked with a link to the detail page
 */

import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';

const CARGO_TYPES = [
  { value: 'electronics',      label: 'Electronics',       icon: '💻' },
  { value: 'textiles',         label: 'Textiles',          icon: '🧵' },
  { value: 'medical_supplies', label: 'Medical Supplies',  icon: '💊' },
  { value: 'consumer_goods',   label: 'Consumer Goods',    icon: '📦' },
  { value: 'machinery',        label: 'Machinery',         icon: '⚙️' },
  { value: 'chemicals',        label: 'Chemicals',         icon: '🧪' },
  { value: 'food_products',    label: 'Food Products',     icon: '🍎' },
  { value: 'auto_parts',       label: 'Auto Parts',        icon: '🔧' },
];

const PRIORITIES = [
  { value: 'critical', label: 'Critical', color: '#ef4444', desc: 'Time-sensitive, highest cost tolerance' },
  { value: 'high',     label: 'High',     color: '#f59e0b', desc: 'Fast delivery, moderate cost tolerance' },
  { value: 'medium',   label: 'Medium',   color: '#3b82f6', desc: 'Balanced time and cost' },
  { value: 'low',      label: 'Low',      color: '#10b981', desc: 'Cost-optimized, flexible timing' },
];

const MODE_ICONS = { sea: '🚢', truck: '🚛', rail: '🚂', air: '✈️' };

const TYPE_LABELS = {
  factory: '🏭 Factories',
  port: '⚓ Ports',
  warehouse: '📦 Warehouses',
  distribution_center: '🏬 Distribution Centers',
  retail_hub: '🏪 Retail Hubs',
};

export default function BookingEngine({ onToast }) {
  const [isOpen, setIsOpen] = useState(false);
  const [step, setStep] = useState(1);
  const [nodeGroups, setNodeGroups] = useState({});

  // Form state
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [cargoType, setCargoType] = useState('electronics');
  const [priority, setPriority] = useState('medium');
  const [weightKg, setWeightKg] = useState(5000);

  // Result state
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [routeResult, setRouteResult] = useState(null);
  const [selectedAlt, setSelectedAlt] = useState(-1); // -1 = best route

  // Fetch nodes when modal opens
  useEffect(() => {
    if (isOpen && Object.keys(nodeGroups).length === 0) {
      fetch('http://localhost:8000/api/nodes/summary')
        .then(res => res.json())
        .then(data => setNodeGroups(data.groups || {}))
        .catch(() => {});
    }
  }, [isOpen]);

  const resetForm = () => {
    setStep(1);
    setOrigin('');
    setDestination('');
    setCargoType('electronics');
    setPriority('medium');
    setWeightKg(5000);
    setRouteResult(null);
    setError('');
    setSelectedAlt(-1);
  };

  const handleClose = () => {
    setIsOpen(false);
    resetForm();
  };

  // Step 1 → Step 2: Compute route
  const handleComputeRoute = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('http://localhost:8000/api/shipments/book', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          origin,
          destination,
          cargo_type: cargoType,
          priority,
          weight_kg: weightKg,
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.detail || 'Route computation failed');
      }
      const data = await res.json();
      setRouteResult(data);
      setStep(3); // go directly to confirmation since booking is done
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const isFormValid = origin && destination && origin !== destination && cargoType && weightKg > 0;

  // Get node name by ID
  const getNodeName = (id) => {
    for (const nodes of Object.values(nodeGroups)) {
      const n = nodes.find(n => n.id === id);
      if (n) return n.name;
    }
    return id;
  };

  // Currently viewed route (best or alternative)
  const viewedRoute = selectedAlt === -1
    ? routeResult?.route_analytics
    : routeResult?.alternatives?.[selectedAlt];

  return (
    <>
      <button className="book-btn" onClick={() => setIsOpen(true)} id="booking-engine-trigger">
        <span className="book-icon">+</span> Book Shipment
      </button>

      {isOpen && (
        <div className="modal-overlay booking-overlay" onClick={handleClose}>
          <div
            className={`modal-content booking-modal ${step >= 2 ? 'booking-modal-wide' : ''}`}
            onClick={e => e.stopPropagation()}
          >
            {/* ── Header ── */}
            <div className="modal-header booking-header">
              <div className="booking-header-left">
                <h2>
                  {step === 1 && '📦 New Shipment'}
                  {step === 2 && '🗺️ Route Preview'}
                  {step === 3 && '✅ Shipment Booked'}
                </h2>
                <div className="booking-steps">
                  {[1, 2, 3].map(s => (
                    <div key={s} className={`step-dot ${step >= s ? 'active' : ''} ${step === s ? 'current' : ''}`}>
                      {step > s ? '✓' : s}
                    </div>
                  ))}
                </div>
              </div>
              <button className="close-btn" onClick={handleClose}>×</button>
            </div>

            {/* ── Step 1: Configure ── */}
            {step === 1 && (
              <>
                <div className="modal-body form-group booking-form">
                  {/* Origin */}
                  <label>Origin Node</label>
                  <select value={origin} onChange={e => setOrigin(e.target.value)} id="booking-origin">
                    <option value="">— Select Origin —</option>
                    {Object.entries(nodeGroups).map(([type, nodes]) => (
                      <optgroup key={type} label={TYPE_LABELS[type] || type}>
                        {nodes.map(n => (
                          <option key={n.id} value={n.id} disabled={n.id === destination}>
                            {n.name} ({n.id}) — {n.status}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>

                  {/* Destination */}
                  <label>Destination Node</label>
                  <select value={destination} onChange={e => setDestination(e.target.value)} id="booking-destination">
                    <option value="">— Select Destination —</option>
                    {Object.entries(nodeGroups).map(([type, nodes]) => (
                      <optgroup key={type} label={TYPE_LABELS[type] || type}>
                        {nodes.map(n => (
                          <option key={n.id} value={n.id} disabled={n.id === origin}>
                            {n.name} ({n.id}) — {n.status}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>

                  {/* Cargo Type */}
                  <label>Cargo Type</label>
                  <div className="cargo-grid">
                    {CARGO_TYPES.map(ct => (
                      <button
                        key={ct.value}
                        className={`cargo-chip ${cargoType === ct.value ? 'selected' : ''}`}
                        onClick={() => setCargoType(ct.value)}
                        type="button"
                      >
                        <span className="cargo-icon">{ct.icon}</span>
                        <span>{ct.label}</span>
                      </button>
                    ))}
                  </div>

                  {/* Priority */}
                  <label>Priority</label>
                  <div className="priority-grid">
                    {PRIORITIES.map(p => (
                      <button
                        key={p.value}
                        className={`priority-chip ${priority === p.value ? 'selected' : ''}`}
                        style={{ '--pri-color': p.color }}
                        onClick={() => setPriority(p.value)}
                        type="button"
                      >
                        <span className="pri-label">{p.label}</span>
                        <span className="pri-desc">{p.desc}</span>
                      </button>
                    ))}
                  </div>

                  {/* Weight */}
                  <label>Weight (kg)</label>
                  <input
                    type="number"
                    value={weightKg}
                    onChange={e => setWeightKg(Number(e.target.value))}
                    min={1}
                    placeholder="e.g. 5000"
                    id="booking-weight"
                  />

                  {origin && destination && origin === destination && (
                    <div className="booking-error">Origin and destination must be different</div>
                  )}
                  {error && <div className="booking-error">{error}</div>}
                </div>

                <div className="modal-actions">
                  <button className="btn-secondary" onClick={handleClose}>Cancel</button>
                  <button
                    className="btn-book-primary"
                    onClick={handleComputeRoute}
                    disabled={!isFormValid || loading}
                    id="booking-compute-btn"
                  >
                    {loading ? (
                      <><span className="btn-spinner" /> Computing Route...</>
                    ) : (
                      <>🚀 Compute & Book</>
                    )}
                  </button>
                </div>
              </>
            )}

            {/* ── Step 3: Confirmation (booking is instant) ── */}
            {step === 3 && routeResult && (
              <>
                <div className="modal-body booking-success-body">
                  {/* Success header */}
                  <div className="booking-success-card">
                    <div className="success-check">✓</div>
                    <div className="success-id">{routeResult.shipment.id}</div>
                    <div className="success-subtitle">Shipment booked successfully</div>
                  </div>

                  {/* Route summary */}
                  <div className="route-summary-section">
                    <div className="route-summary-header">
                      <span className="rsh-label">Optimal Route</span>
                      <span className="rsh-score">
                        Score: {routeResult.route_analytics.composite_score.toFixed(2)}
                      </span>
                    </div>

                    {/* Route path visualization */}
                    <div className="route-path-viz">
                      {routeResult.shipment.planned_route.map((nodeId, idx) => (
                        <div key={nodeId} className="rpv-segment">
                          <div className={`rpv-node ${idx === 0 ? 'origin' : idx === routeResult.shipment.planned_route.length - 1 ? 'dest' : ''}`}>
                            <div className="rpv-dot" />
                            <div className="rpv-id">{nodeId}</div>
                            <div className="rpv-name">{getNodeName(nodeId)}</div>
                          </div>
                          {idx < routeResult.shipment.planned_route.length - 1 && (
                            <div className="rpv-edge">
                              <div className="rpv-line" />
                              <span className="rpv-mode">
                                {MODE_ICONS[routeResult.route_analytics.legs[idx]?.transport_mode] || '→'}
                              </span>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>

                    {/* Metrics cards */}
                    <div className="route-metrics-grid">
                      <div className="rm-card">
                        <div className="rm-value">{routeResult.route_analytics.total_transit_hrs.toFixed(0)}h</div>
                        <div className="rm-label">Transit Time</div>
                      </div>
                      <div className="rm-card">
                        <div className="rm-value">${routeResult.route_analytics.total_cost.toFixed(0)}</div>
                        <div className="rm-label">Est. Cost/Unit</div>
                      </div>
                      <div className="rm-card">
                        <div className="rm-value">{routeResult.route_analytics.total_distance_km.toLocaleString()} km</div>
                        <div className="rm-label">Distance</div>
                      </div>
                      <div className="rm-card">
                        <div className="rm-value">{routeResult.route_analytics.hop_count}</div>
                        <div className="rm-label">Hops</div>
                      </div>
                    </div>

                    {/* Per-hop breakdown table */}
                    <div className="route-legs-table">
                      <div className="rlt-header">
                        <span>Leg</span>
                        <span>Mode</span>
                        <span>Distance</span>
                        <span>Transit</span>
                        <span>Cost</span>
                      </div>
                      {routeResult.route_analytics.legs.map((leg, idx) => (
                        <div key={idx} className="rlt-row">
                          <span className="rlt-leg">{leg.from_name?.split(' ')[0]} → {leg.to_name?.split(' ')[0]}</span>
                          <span className="rlt-mode">{MODE_ICONS[leg.transport_mode] || '📦'} {leg.transport_mode}</span>
                          <span>{leg.distance_km.toLocaleString()} km</span>
                          <span>{leg.transit_hrs}h</span>
                          <span>${leg.cost_per_unit}</span>
                        </div>
                      ))}
                    </div>

                    {/* Alternatives */}
                    {routeResult.alternatives?.length > 0 && (
                      <div className="alternatives-section">
                        <div className="alt-header">Alternative Routes</div>
                        {routeResult.alternatives.map((alt, idx) => (
                          <div key={idx} className="alt-card">
                            <div className="alt-path">
                              {alt.path.join(' → ')}
                            </div>
                            <div className="alt-metrics">
                              <span>⏱ {alt.total_transit_hrs.toFixed(0)}h</span>
                              <span>💰 ${alt.total_cost.toFixed(0)}</span>
                              <span>📏 {alt.total_distance_km.toLocaleString()} km</span>
                              <span>🎯 {alt.composite_score.toFixed(2)}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="modal-actions booking-success-actions">
                  <button className="btn-secondary" onClick={handleClose}>Close</button>
                  <Link
                    to={`/shipment/${routeResult.shipment.id}`}
                    className="btn-book-primary btn-detail-link"
                    onClick={handleClose}
                  >
                    View Full Details →
                  </Link>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
