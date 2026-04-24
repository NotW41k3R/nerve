/**
 * AlertPanel.jsx
 * Right sidebar showing live disruption alerts pushed from
 * the backend via WebSocket, plus a weather overview grid.
 */

export default function AlertPanel({ alerts, weather, timestamp }) {
  const alertCount = alerts?.length || 0;
  const lastScan = timestamp
    ? new Date(timestamp).toLocaleTimeString()
    : '--:--:--';

  /* Which node IDs have alerts */
  const disruptedIds = new Set((alerts || []).map((a) => a.node_id));

  return (
    <aside className="alert-panel">
      {/* ── Header ── */}
      <div className="alert-panel-header">
        <h2>
          Disruption Alerts
          <span className={`alert-count ${alertCount === 0 ? 'zero' : ''}`}>
            {alertCount}
          </span>
        </h2>
        <div className="last-scan">Last scan: {lastScan}</div>
      </div>

      {/* ── Alert Cards ── */}
      <div className="alert-list">
        {alertCount === 0 ? (
          <div className="no-alerts">
            <div className="check-icon">&#10003;</div>
            <h3>All Clear</h3>
            <p>No weather disruptions detected across the network.</p>
          </div>
        ) : (
          alerts.map((alert, i) => (
            <div
              key={`${alert.node_id}-${i}`}
              className={`alert-card severity-${alert.severity}`}
            >
              <div className="alert-card-header">
                <span className={`severity-tag ${alert.severity}`}>
                  {alert.severity}
                </span>
                <span className="alert-delay">
                  +{alert.estimated_delay_hrs}h delay
                </span>
              </div>

              <div className="alert-node-name">
                {alert.node_name}
              </div>
              <div className="alert-node-id">{alert.node_id}</div>

              <div className="alert-reasons">
                {alert.reasons.map((reason, j) => (
                  <div key={j} className="alert-reason">{reason}</div>
                ))}
              </div>

              <div className="alert-weather-row">
                <div className="weather-chip">
                  Wind <span className="weather-value">
                    {alert.weather.wind_speed_kmh.toFixed(0)} km/h
                  </span>
                </div>
                <div className="weather-chip">
                  Rain <span className="weather-value">
                    {alert.weather.precipitation_mm.toFixed(1)} mm
                  </span>
                </div>
                <div className="weather-chip">
                  Temp <span className="weather-value">
                    {alert.weather.temperature_c.toFixed(1)}°C
                  </span>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* ── Weather Overview Grid ── */}
      {weather && weather.length > 0 && (
        <div className="weather-section">
          <div className="weather-section-header">
            Weather Overview ({weather.length} nodes)
          </div>
          <div className="weather-grid">
            {weather.map((w) => (
              <div
                key={w.node_id}
                className={`weather-node-card ${
                  disruptedIds.has(w.node_id) ? 'disrupted' : ''
                }`}
              >
                <div className="wn-name">{w.node_name}</div>
                <div className="wn-condition">{w.condition}</div>
                <div className="wn-stats">
                  <span>{w.temperature_c.toFixed(0)}°C</span>
                  <span>{w.wind_speed_kmh.toFixed(0)} km/h</span>
                  <span>{w.precipitation_mm.toFixed(1)} mm</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </aside>
  );
}
