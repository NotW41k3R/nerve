import { useState } from 'react';

export default function ShipmentSearch({ onResult }) {
  const [query, setQuery] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!query.trim()) return;

    setLoading(true);
    setError('');
    setResult(null);
    if (onResult) onResult(null);

    try {
      const res = await fetch(`http://localhost:8000/api/shipments/${query.trim()}`);
      if (!res.ok) {
        if (res.status === 404) {
          throw new Error('Shipment not found');
        }
        throw new Error('Failed to fetch shipment data');
      }
      const data = await res.json();
      setResult(data);
      if (onResult) onResult(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="shipment-search-panel">
      <div className="search-header">
        <h3>Shipment Tracker</h3>
      </div>
      
      <form onSubmit={handleSearch} className="search-form">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Enter Shipment ID (e.g. S001)"
          className="search-input"
        />
        <button type="submit" className="search-btn" disabled={loading}>
          {loading ? 'Searching...' : 'Search'}
        </button>
      </form>

      {error && <div className="search-error">{error}</div>}

      {result && (
        <div className="search-result">
          <div className="result-header">
            <span className="result-id">{result.id}</span>
            <span className={`result-status status-${result.status}`}>
              {result.status.replace('_', ' ')}
            </span>
          </div>

          <div className="result-details">
            <div className="detail-row">
              <span className="detail-label">Priority:</span>
              <span className={`priority-tag priority-${result.priority}`}>{result.priority}</span>
            </div>
            <div className="detail-row">
              <span className="detail-label">Cargo:</span>
              <span>{result.cargo_type.replace('_', ' ')}</span>
            </div>
            <div className="detail-row">
              <span className="detail-label">Weight:</span>
              <span>{(result.weight_kg / 1000).toFixed(1)} tons</span>
            </div>
          </div>

          <div className="route-progress">
            <div className="route-nodes-scroll">
              <div className="route-nodes-full">
                {result.planned_route.map((nodeId, idx) => {
                  const isCurrent = nodeId === result.current_node;
                  const isPast = result.route_taken.includes(nodeId) && !isCurrent;
                  
                  let statusClass = 'future';
                  if (isCurrent) statusClass = 'current';
                  if (isPast) statusClass = 'past';

                  return (
                    <div key={nodeId} className="route-segment-wrapper">
                      <div className={`node ${statusClass}`}>
                        <div className={`node-dot ${statusClass}`}></div>
                        <div className="node-id">{nodeId}</div>
                        {idx === 0 && <div className="node-label">Origin</div>}
                        {idx === result.planned_route.length - 1 && <div className="node-label">Dest</div>}
                        {isCurrent && <div className="node-label">Current</div>}
                      </div>
                      {idx < result.planned_route.length - 1 && (
                        <div className={`route-line ${isPast || isCurrent ? 'past-line' : 'future-line'}`}></div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {result.disruptions && result.disruptions.length > 0 && (
            <div className="result-disruptions">
              <h4>Active Disruptions</h4>
              {result.disruptions.map((d, i) => (
                <div key={i} className="disruption-item">
                  <div className="disruption-header">
                    <span className="disruption-type">{d.type.replace('_', ' ')}</span>
                    <span className="disruption-delay">+{d.delay_hrs}h</span>
                  </div>
                  <div className="disruption-desc">{d.description}</div>
                </div>
              ))}
            </div>
          )}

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
        </div>
      )}
    </div>
  );
}
