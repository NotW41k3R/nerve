import { useState } from 'react';
import { Link } from 'react-router-dom';

const QUICK_IDS = ['S001', 'S005', 'S012', 'S025', 'S048'];

export default function ShipmentSearch({ onResult, agentLogs = [] }) {
  const [query, setQuery]   = useState('');
  const [result, setResult] = useState(null);
  const [error, setError]   = useState('');
  const [loading, setLoading] = useState(false);

  const fetchShipment = async (id) => {
    setLoading(true);
    setError('');
    setResult(null);
    if (onResult) onResult(null);

    try {
      const res = await fetch(`http://localhost:8000/api/shipments/${id.trim()}`);
      if (!res.ok) throw new Error(res.status === 404 ? 'Shipment not found' : 'Fetch failed');
      const data = await res.json();
      setResult(data);
      if (onResult) onResult(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = (e) => {
    e.preventDefault();
    if (query.trim()) fetchShipment(query.trim().toUpperCase());
  };

  const handleQuickPick = (id) => {
    setQuery(id);
    fetchShipment(id);
  };

  const handleRefresh = () => {
    if (result?.id) fetchShipment(result.id);
  };

  // Check if Optimizer rerouted this specific shipment
  const isRerouted = result && agentLogs.some(
    log => log.agent === 'Optimizer' && log.action?.includes(result.id)
  );

  return (
    <div className="shipment-search-panel">
      <div className="search-header">
        <h3>Shipment Tracker</h3>
      </div>

      <form onSubmit={handleSearch} className="search-form">
        <input
          type="text"
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="Shipment ID (e.g. S001–S050)"
          className="search-input"
        />
        <button type="submit" className="search-btn" disabled={loading}>
          {loading ? '···' : 'Track'}
        </button>
      </form>

      {/* Quick-pick chips */}
      <div className="quick-picks">
        {QUICK_IDS.map(id => (
          <button
            key={id}
            className="quick-chip"
            onClick={() => handleQuickPick(id)}
            disabled={loading}
          >
            {id}
          </button>
        ))}
      </div>

      {error && <div className="search-error">{error}</div>}

      {result && (
        <div className="search-result">
          {/* Header row */}
          <div className="result-header">
            <div className="result-id-group">
              <span className="result-id">{result.id}</span>
              {isRerouted && (
                <span className="reroute-badge">🔀 AI Rerouted</span>
              )}
            </div>
            <div className="result-header-right">
              <span className={`result-status status-${result.status}`}>
                {result.status.replace('_', ' ')}
              </span>
              <button className="refresh-btn" onClick={handleRefresh} title="Refresh route">
                ↻
              </button>
            </div>
          </div>

          {/* Details */}
          <div className="result-details">
            <div className="detail-row">
              <span className="detail-label">Priority:</span>
              <span className={`priority-tag priority-${result.priority}`}>{result.priority}</span>
            </div>
            <div className="detail-row">
              <span className="detail-label">Cargo:</span>
              <span>{result.cargo_type.replace(/_/g, ' ')}</span>
            </div>
            <div className="detail-row">
              <span className="detail-label">Weight:</span>
              <span>{(result.weight_kg / 1000).toFixed(1)} tons</span>
            </div>
          </div>

          {/* Route progress */}
          <div className="route-progress">
            <div className="route-nodes-full">
              {result.planned_route.map((nodeId, idx) => {
                const isCurrent = nodeId === result.current_node;
                const isPast    = result.route_taken.includes(nodeId) && !isCurrent;
                const statusClass = isCurrent ? 'current' : isPast ? 'past' : 'future';

                return (
                  <div key={nodeId} className="route-segment-wrapper">
                    <div className={`node ${statusClass}`}>
                      <div className={`node-dot ${statusClass}`} />
                      <div className="node-id">{nodeId}</div>
                      {idx === 0 && <div className="node-label">Origin</div>}
                      {idx === result.planned_route.length - 1 && <div className="node-label">Dest</div>}
                      {isCurrent && <div className="node-label">Here</div>}
                    </div>
                    {idx < result.planned_route.length - 1 && (
                      <div className={`route-line ${isPast || isCurrent ? 'past-line' : 'future-line'}`} />
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Active disruptions */}
          {result.disruptions?.length > 0 && (
            <div className="result-disruptions">
              <h4>Active Disruptions</h4>
              {result.disruptions.map((d, i) => (
                <div key={i} className="disruption-item">
                  <div className="disruption-header">
                    <span>{d.type.replace('_', ' ')}</span>
                    <span>+{d.delay_hrs}h</span>
                  </div>
                  <div className="disruption-desc">{d.description}</div>
                </div>
              ))}
            </div>
          )}

          {/* Timing */}
          <div className="timing-info">
            <div className="timing-item">
              <span className="timing-label">Departed:</span>
              <span>{new Date(result.departure_time).toLocaleDateString()}</span>
            </div>
            <div className="timing-item">
              <span className="timing-label">Est. Arrival:</span>
              <span>{new Date(result.estimated_arrival).toLocaleDateString()}</span>
            </div>
          </div>

          {/* Full Detail Link */}
          <Link to={`/shipment/${result.id}`} className="detail-link">
            View Full Details →
          </Link>
        </div>
      )}
    </div>
  );
}
