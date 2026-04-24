/**
 * AlertPanel.jsx
 * Right sidebar showing live disruption alerts pushed from
 * the backend via WebSocket, plus a weather overview grid.
 */

/* ── Weather helpers ──────────────────────────────────────── */

/** Map WMO condition label → emoji icon */
function weatherIcon(condition = '') {
  const c = condition.toLowerCase();
  if (c.includes('thunder'))              return '⛈';
  if (c.includes('snow') || c.includes('blizzard')) return '🌨';
  if (c.includes('sleet') || c.includes('freezing')) return '🌧';
  if (c.includes('heavy rain') || c.includes('downpour')) return '🌧';
  if (c.includes('rain') || c.includes('drizzle') || c.includes('shower')) return '🌦';
  if (c.includes('fog') || c.includes('mist') || c.includes('haze')) return '🌫';
  if (c.includes('overcast'))             return '☁';
  if (c.includes('partly') || c.includes('mostly cloudy')) return '🌤';
  if (c.includes('cloudy'))               return '🌥';
  if (c.includes('clear') || c.includes('sunny')) return '☀';
  return '🌡';
}

/** Return a CSS class for temperature coloring */
function tempClass(t) {
  if (t >= 40) return 'temp-extreme-hot';
  if (t >= 30) return 'temp-hot';
  if (t <   0) return 'temp-cold';
  if (t <  10) return 'temp-cool';
  return '';
}

/** Wind severity class */
function windClass(kmh) {
  if (kmh >= 80) return 'wind-critical';
  if (kmh >= 60) return 'wind-high';
  if (kmh >= 40) return 'wind-medium';
  return '';
}

export default function AlertPanel({ alerts, weather, timestamp, connected }) {
  const alertCount = alerts?.length || 0;
  const lastScan = timestamp
    ? new Date(timestamp).toLocaleTimeString()
    : '--:--:--';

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
      <div className={`alert-list${alertCount > 0 ? ' has-alerts' : ''}`}>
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

              <div className="alert-node-name">{alert.node_name}</div>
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
            <span>Weather Overview</span>
            <span className="wn-node-count">{weather.length} nodes</span>
          </div>
          <div className="weather-grid">
            {weather.map((w) => {
              const isDisrupted = disruptedIds.has(w.node_id);
              const icon        = weatherIcon(w.condition);
              const hasRain     = w.precipitation_mm > 0.1;

              return (
                <div
                  key={w.node_id}
                  className={`weather-node-card${isDisrupted ? ' disrupted' : ''}`}
                >
                  {/* Disrupted badge */}
                  {isDisrupted && (
                    <div className="wn-disrupted-tag">⚠ Alert</div>
                  )}

                  {/* Top row: icon + name */}
                  <div className="wn-top">
                    <span className="wn-icon">{icon}</span>
                    <div className="wn-info">
                      <div className="wn-name">{w.node_name}</div>
                      <div className="wn-condition">{w.condition}</div>
                    </div>
                  </div>

                  {/* Bottom row: metrics */}
                  <div className="wn-metrics">
                    <div className="wn-metric">
                      <span className="wn-metric-label">Temp</span>
                      <span className={`wn-metric-val ${tempClass(w.temperature_c)}`}>
                        {w.temperature_c.toFixed(0)}°C
                      </span>
                    </div>
                    <div className="wn-metric">
                      <span className="wn-metric-label">Wind</span>
                      <span className={`wn-metric-val ${windClass(w.wind_speed_kmh)}`}>
                        {w.wind_speed_kmh.toFixed(0)} km/h
                      </span>
                    </div>
                    {hasRain && (
                      <div className="wn-metric">
                        <span className="wn-metric-label">Rain</span>
                        <span className="wn-metric-val wn-rain">
                          {w.precipitation_mm.toFixed(1)} mm
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </aside>
  );
}
