/**
 * AlertPanel.jsx
 * Right sidebar showing live disruption alerts + weather overview.
 * Click any alert or weather card to open a full-screen detail modal.
 */
import { useState } from 'react';

/* ── Weather helpers ──────────────────────────────────────── */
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

function tempClass(t) {
  if (t >= 40) return 'temp-extreme-hot';
  if (t >= 30) return 'temp-hot';
  if (t <   0) return 'temp-cold';
  if (t <  10) return 'temp-cool';
  return '';
}

function windClass(kmh) {
  if (kmh >= 80) return 'wind-critical';
  if (kmh >= 60) return 'wind-high';
  if (kmh >= 40) return 'wind-medium';
  return '';
}

/* ── Disruption Alert Modal ─────────────────────────────── */
function AlertModal({ alerts, onClose }) {
  if (!alerts) return null;
  return (
    <div className="fullscreen-modal-overlay" onClick={onClose}>
      <div className="fullscreen-modal-content" onClick={e => e.stopPropagation()}>
        <div className="fmodal-header">
          <div className="fmodal-title-row">
            <span className="fmodal-icon">⚠</span>
            <h2>Disruption Alerts</h2>
            <span className="fmodal-count">{alerts.length} active</span>
          </div>
          <button className="fmodal-close" onClick={onClose}>✕</button>
        </div>
        <div className="fmodal-body fmodal-alerts-grid">
          {alerts.map((alert, i) => (
            <div key={`${alert.node_id}-${i}`} className={`fmodal-alert-card severity-${alert.severity}`}>
              <div className="fmodal-alert-header">
                <span className={`severity-tag ${alert.severity}`}>{alert.severity}</span>
                <span className="alert-delay">+{alert.estimated_delay_hrs}h delay</span>
              </div>
              <div className="fmodal-alert-node">{alert.node_name}</div>
              <div className="fmodal-alert-id">{alert.node_id}</div>
              <div className="fmodal-alert-reasons">
                {alert.reasons.map((reason, j) => (
                  <div key={j} className="alert-reason">{reason}</div>
                ))}
              </div>
              <div className="fmodal-alert-weather">
                <div className="fmodal-weather-chip">
                  <span className="fmodal-chip-label">💨 Wind</span>
                  <span className="fmodal-chip-val">{alert.weather.wind_speed_kmh.toFixed(0)} km/h</span>
                </div>
                <div className="fmodal-weather-chip">
                  <span className="fmodal-chip-label">🌧 Rain</span>
                  <span className="fmodal-chip-val">{alert.weather.precipitation_mm.toFixed(1)} mm</span>
                </div>
                <div className="fmodal-weather-chip">
                  <span className="fmodal-chip-label">🌡 Temp</span>
                  <span className="fmodal-chip-val">{alert.weather.temperature_c.toFixed(1)}°C</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ── Weather Overview Modal ──────────────────────────────── */
function WeatherModal({ weather, disruptedIds, onClose }) {
  if (!weather) return null;
  return (
    <div className="fullscreen-modal-overlay" onClick={onClose}>
      <div className="fullscreen-modal-content" onClick={e => e.stopPropagation()}>
        <div className="fmodal-header">
          <div className="fmodal-title-row">
            <span className="fmodal-icon">🌍</span>
            <h2>Weather Overview</h2>
            <span className="fmodal-count">{weather.length} nodes</span>
          </div>
          <button className="fmodal-close" onClick={onClose}>✕</button>
        </div>
        <div className="fmodal-body fmodal-weather-grid">
          {weather.map((w) => {
            const isDisrupted = disruptedIds.has(w.node_id);
            const icon = weatherIcon(w.condition);
            const hasRain = w.precipitation_mm > 0.1;
            return (
              <div key={w.node_id} className={`fmodal-weather-card${isDisrupted ? ' disrupted' : ''}`}>
                {isDisrupted && <div className="wn-disrupted-tag">⚠ Alert</div>}
                <div className="fmodal-wc-top">
                  <span className="fmodal-wc-icon">{icon}</span>
                  <div>
                    <div className="fmodal-wc-name">{w.node_name}</div>
                    <div className="fmodal-wc-condition">{w.condition}</div>
                  </div>
                </div>
                <div className="fmodal-wc-metrics">
                  <div className="fmodal-wc-metric">
                    <span className="fmodal-wc-label">Temp</span>
                    <span className={`fmodal-wc-val ${tempClass(w.temperature_c)}`}>{w.temperature_c.toFixed(0)}°C</span>
                  </div>
                  <div className="fmodal-wc-metric">
                    <span className="fmodal-wc-label">Wind</span>
                    <span className={`fmodal-wc-val ${windClass(w.wind_speed_kmh)}`}>{w.wind_speed_kmh.toFixed(0)} km/h</span>
                  </div>
                  {hasRain && (
                    <div className="fmodal-wc-metric">
                      <span className="fmodal-wc-label">Rain</span>
                      <span className="fmodal-wc-val wn-rain">{w.precipitation_mm.toFixed(1)} mm</span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default function AlertPanel({ alerts, weather, timestamp, connected }) {
  const alertCount = alerts?.length || 0;
  const lastScan = timestamp
    ? new Date(timestamp).toLocaleTimeString()
    : '--:--:--';

  const disruptedIds = new Set((alerts || []).map((a) => a.node_id));

  const [alertModalOpen, setAlertModalOpen] = useState(false);
  const [weatherModalOpen, setWeatherModalOpen] = useState(false);

  return (
    <aside className="alert-panel">
      {/* ── Disruption Alerts Section ── */}
      <div
        className="alert-panel-header clickable-section"
        onClick={() => alertCount > 0 && setAlertModalOpen(true)}
        style={{ cursor: alertCount > 0 ? 'pointer' : 'default' }}
      >
        <div className="alert-header-row">
          <h2>
            Disruption Alerts
            <span className={`alert-count ${alertCount === 0 ? 'zero' : ''}`}>
              {alertCount}
            </span>
          </h2>
          {alertCount > 0 && (
            <span className="expand-hint-icon">⛶</span>
          )}
        </div>
        <div className="last-scan">Last scan: {lastScan}</div>
      </div>

      {/* ── Alert Cards (compact preview) ── */}
      <div className={`alert-list${alertCount > 0 ? ' has-alerts' : ''}`}>
        {alertCount === 0 ? (
          <div className="no-alerts">
            <div className="check-icon">&#10003;</div>
            <h3>All Clear</h3>
            <p>No disruptions detected.</p>
          </div>
        ) : (
          alerts.slice(0, 3).map((alert, i) => (
            <div
              key={`${alert.node_id}-${i}`}
              className={`alert-card severity-${alert.severity}`}
              onClick={() => setAlertModalOpen(true)}
              style={{ cursor: 'pointer' }}
            >
              <div className="alert-card-header">
                <span className={`severity-tag ${alert.severity}`}>{alert.severity}</span>
                <span className="alert-delay">+{alert.estimated_delay_hrs}h</span>
              </div>
              <div className="alert-node-name">{alert.node_name}</div>
              <div className="alert-node-id">{alert.node_id}</div>
              <div className="alert-weather-row">
                <div className="weather-chip">Wind <span className="weather-value">{alert.weather.wind_speed_kmh.toFixed(0)} km/h</span></div>
                <div className="weather-chip">Rain <span className="weather-value">{alert.weather.precipitation_mm.toFixed(1)} mm</span></div>
                <div className="weather-chip">Temp <span className="weather-value">{alert.weather.temperature_c.toFixed(1)}°C</span></div>
              </div>
            </div>
          ))
        )}
        {alertCount > 3 && (
          <button className="see-all-btn" onClick={() => setAlertModalOpen(true)}>
            +{alertCount - 3} more alerts — View All
          </button>
        )}
      </div>

      {/* ── Weather Overview Section ── */}
      {weather && weather.length > 0 && (
        <div className="weather-section">
          <div
            className="weather-section-header clickable-section"
            onClick={() => setWeatherModalOpen(true)}
            style={{ cursor: 'pointer' }}
          >
            <span>Weather Overview</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span className="wn-node-count">{weather.length} nodes</span>
              <span className="expand-hint-icon">⛶</span>
            </div>
          </div>
          <div className="weather-grid">
            {weather.slice(0, 6).map((w) => {
              const isDisrupted = disruptedIds.has(w.node_id);
              const icon = weatherIcon(w.condition);
              const hasRain = w.precipitation_mm > 0.1;
              return (
                <div
                  key={w.node_id}
                  className={`weather-node-card${isDisrupted ? ' disrupted' : ''}`}
                  onClick={() => setWeatherModalOpen(true)}
                  style={{ cursor: 'pointer' }}
                >
                  {isDisrupted && <div className="wn-disrupted-tag">⚠ Alert</div>}
                  <div className="wn-top">
                    <span className="wn-icon">{icon}</span>
                    <div className="wn-info">
                      <div className="wn-name">{w.node_name}</div>
                      <div className="wn-condition">{w.condition}</div>
                    </div>
                  </div>
                  <div className="wn-metrics">
                    <div className="wn-metric">
                      <span className="wn-metric-label">Temp</span>
                      <span className={`wn-metric-val ${tempClass(w.temperature_c)}`}>{w.temperature_c.toFixed(0)}°C</span>
                    </div>
                    <div className="wn-metric">
                      <span className="wn-metric-label">Wind</span>
                      <span className={`wn-metric-val ${windClass(w.wind_speed_kmh)}`}>{w.wind_speed_kmh.toFixed(0)} km/h</span>
                    </div>
                    {hasRain && (
                      <div className="wn-metric">
                        <span className="wn-metric-label">Rain</span>
                        <span className="wn-metric-val wn-rain">{w.precipitation_mm.toFixed(1)} mm</span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          {weather.length > 6 && (
            <button className="see-all-btn" onClick={() => setWeatherModalOpen(true)}>
              +{weather.length - 6} more — View All
            </button>
          )}
        </div>
      )}

      {/* ── Modals ── */}
      {alertModalOpen && (
        <AlertModal alerts={alerts} onClose={() => setAlertModalOpen(false)} />
      )}
      {weatherModalOpen && (
        <WeatherModal weather={weather} disruptedIds={disruptedIds} onClose={() => setWeatherModalOpen(false)} />
      )}
    </aside>
  );
}
