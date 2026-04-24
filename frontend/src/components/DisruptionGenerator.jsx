import React, { useState, useEffect } from 'react';

const PARAMETERS = [
  { value: 'wind_speed_kmh',   label: 'Wind Speed (km/h)' },
  { value: 'wind_gusts_kmh',   label: 'Wind Gusts (km/h)' },
  { value: 'precipitation_mm', label: 'Precipitation (mm/h)' },
  { value: 'temperature_c',    label: 'Temperature (°C)' },
  { value: 'weather_code',     label: 'Weather Code' },
];

export default function DisruptionGenerator({ onToast }) {
  const [isOpen, setIsOpen]     = useState(false);
  const [nodes, setNodes]       = useState([]);
  const [nodeId, setNodeId]     = useState('');
  const [parameter, setParameter] = useState('wind_speed_kmh');
  const [value, setValue]       = useState('');
  const [loading, setLoading]   = useState(false);

  useEffect(() => {
    if (isOpen && nodes.length === 0) {
      fetch('http://localhost:8000/api/network')
        .then(res => res.json())
        .then(data => setNodes(data.nodes || []))
        .catch(err => console.error('Failed to load nodes', err));
    }
  }, [isOpen, nodes.length]);

  const selectedNode = nodes.find(n => n.id === nodeId);

  const handleSimulate = async () => {
    if (!nodeId || !value) return;
    setLoading(true);
    try {
      await fetch('http://localhost:8000/api/disruption/simulate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ node_id: nodeId, parameter, value: parseFloat(value) }),
      });
      setIsOpen(false);
      setValue('');
      if (onToast) {
        const nodeName = selectedNode?.name || nodeId;
        onToast(`⚡ Disruption injected at ${nodeName} — alert on next scan`, 'success');
      }
    } catch (err) {
      console.error('Failed to simulate disruption:', err);
      if (onToast) onToast('❌ Failed to inject — is the backend running?', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleClear = async () => {
    setLoading(true);
    try {
      await fetch('http://localhost:8000/api/disruption/clear', { method: 'POST' });
      setIsOpen(false);
      if (onToast) onToast('✓ All simulated disruptions cleared', 'success');
    } catch (err) {
      console.error('Failed to clear disruptions:', err);
      if (onToast) onToast('❌ Failed to clear — is the backend running?', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <button className="simulate-btn" onClick={() => setIsOpen(true)}>
        <span className="icon">⚡</span> Simulate
      </button>

      {isOpen && (
        <div className="modal-overlay" onClick={() => setIsOpen(false)}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Inject Disruption</h2>
              <button className="close-btn" onClick={() => setIsOpen(false)}>×</button>
            </div>

            <div className="modal-body form-group">
              <label>Target Node</label>
              <select value={nodeId} onChange={e => setNodeId(e.target.value)}>
                <option value="">-- Select Node --</option>
                {nodes.map(n => (
                  <option key={n.id} value={n.id}>{n.name} ({n.id})</option>
                ))}
              </select>

              <label>Parameter</label>
              <select value={parameter} onChange={e => setParameter(e.target.value)}>
                {PARAMETERS.map(p => (
                  <option key={p.value} value={p.value}>{p.label}</option>
                ))}
              </select>

              <label>Value</label>
              <input
                type="number"
                value={value}
                onChange={e => setValue(e.target.value)}
                placeholder="e.g. 120 for wind, -25 for cold"
              />
              <div className="hint-text">
                Hint: Wind &gt; 60 km/h · Rain &gt; 15 mm · Temp &gt; 44°C or &lt; −20°C triggers alerts.
              </div>
            </div>

            <div className="modal-actions">
              <button className="btn-secondary" onClick={handleClear} disabled={loading}>
                Clear Active
              </button>
              <button
                className="btn-primary"
                onClick={handleSimulate}
                disabled={loading || !nodeId || !value}
              >
                {loading ? 'Injecting...' : 'Inject Disruption'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
