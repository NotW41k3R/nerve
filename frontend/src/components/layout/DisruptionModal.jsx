import React, { useState, useEffect } from 'react';
import { simulateDisruption } from '../../services/api';
import { useNetwork } from '../../context/NetworkContext';

const DISRUPTION_PRESETS = [
  { label: '🌪️ Typhoon (140 km/h winds)', parameter: 'wind_speed_kmh', value: 140 },
  { label: '🌧️ Monsoon Flooding (95mm rain)', parameter: 'precipitation_mm', value: 95 },
  { label: '💨 Severe Storm (120 km/h gusts)', parameter: 'wind_gusts_kmh', value: 120 },
  { label: '🌡️ Extreme Heat (52°C)', parameter: 'temperature_c', value: 52 },
  { label: '💧 Humidity Surge (99%)', parameter: 'humidity_pct', value: 99 },
];

const overlayStyle = {
  position: 'fixed',
  top: 0, left: 0, right: 0, bottom: 0,
  background: 'rgba(0,0,0,0.6)',
  backdropFilter: 'blur(4px)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 1000,
};

const modalStyle = {
  background: 'var(--bg-surface)',
  border: '1px solid var(--glass-border)',
  borderRadius: '12px',
  padding: '2rem',
  width: '480px',
  maxHeight: '85vh',
  overflowY: 'auto',
  boxShadow: '0 25px 60px rgba(0,0,0,0.5)',
};

export default function DisruptionModal({ isOpen, onClose }) {
  const { nodes } = useNetwork();
  const [selectedNode, setSelectedNode] = useState('');
  const [selectedPreset, setSelectedPreset] = useState(0);
  const [customParam, setCustomParam] = useState('wind_speed_kmh');
  const [customValue, setCustomValue] = useState(140);
  const [useCustom, setUseCustom] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (isOpen && nodes.length > 0 && !selectedNode) {
      setSelectedNode(nodes[0].id);
    }
  }, [isOpen, nodes]);

  if (!isOpen) return null;

  const handleSubmit = async () => {
    if (!selectedNode) return;
    setLoading(true);
    setResult(null);
    try {
      const payload = useCustom
        ? { node_id: selectedNode, parameter: customParam, value: parseFloat(customValue) }
        : { node_id: selectedNode, ...DISRUPTION_PRESETS[selectedPreset] };
      // remove label from payload
      delete payload.label;
      
      await simulateDisruption(payload);

      const nodeName = nodes.find(n => n.id === selectedNode)?.name || selectedNode;
      const desc = useCustom ? `${customParam} = ${customValue}` : DISRUPTION_PRESETS[selectedPreset].label;
      setResult({ success: true, message: `✅ Disruption injected at ${nodeName}: ${desc}. Auto-scan will detect it within 60s, or click "Run Scan" in the Topbar for instant results.` });
    } catch (e) {
      setResult({ success: false, message: `❌ Failed: ${e.message}` });
    } finally {
      setLoading(false);
    }
  };

  const labelStyle = {
    fontSize: '0.7rem',
    fontWeight: 800,
    color: 'var(--text-muted)',
    textTransform: 'uppercase',
    marginBottom: '0.5rem',
    display: 'block',
  };

  const selectStyle = {
    width: '100%',
    padding: '0.75rem',
    background: 'var(--bg-main)',
    border: '1px solid var(--glass-border)',
    borderRadius: '6px',
    color: 'var(--text-main)',
    fontSize: '0.85rem',
    fontWeight: 600,
    outline: 'none',
    cursor: 'pointer',
  };

  const inputStyle = {
    ...selectStyle,
    cursor: 'text',
  };

  // Group nodes by type for the dropdown
  const nodesByType = {};
  nodes.forEach(n => {
    const type = n.type || 'unknown';
    if (!nodesByType[type]) nodesByType[type] = [];
    nodesByType[type].push(n);
  });

  return (
    <div style={overlayStyle} onClick={onClose}>
      <div style={modalStyle} onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 900, color: 'var(--text-main)' }}>🌪️ Simulate Disruption</h2>
            <p style={{ margin: '0.25rem 0 0', fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600 }}>
              Inject extreme weather conditions onto a network node
            </p>
          </div>
          <button onClick={onClose} style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', fontSize: '1.5rem', cursor: 'pointer', padding: '0.5rem' }}>×</button>
        </div>

        {/* Node Selector */}
        <div style={{ marginBottom: '1.25rem' }}>
          <label style={labelStyle}>Target Node</label>
          <select style={selectStyle} value={selectedNode} onChange={e => setSelectedNode(e.target.value)}>
            {Object.entries(nodesByType).map(([type, typeNodes]) => (
              <optgroup key={type} label={type.toUpperCase()}>
                {typeNodes.map(n => (
                  <option key={n.id} value={n.id}>
                    {n.id} — {n.name} ({n.status})
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>

        {/* Mode toggle */}
        <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.25rem' }}>
          <button
            onClick={() => setUseCustom(false)}
            style={{
              flex: 1, padding: '0.6rem', borderRadius: '6px', border: '1px solid var(--glass-border)',
              background: !useCustom ? 'var(--accent-primary)' : 'transparent',
              color: !useCustom ? '#000' : 'var(--text-muted)',
              fontWeight: 700, fontSize: '0.75rem', cursor: 'pointer',
            }}
          >
            Preset Scenarios
          </button>
          <button
            onClick={() => setUseCustom(true)}
            style={{
              flex: 1, padding: '0.6rem', borderRadius: '6px', border: '1px solid var(--glass-border)',
              background: useCustom ? 'var(--accent-primary)' : 'transparent',
              color: useCustom ? '#000' : 'var(--text-muted)',
              fontWeight: 700, fontSize: '0.75rem', cursor: 'pointer',
            }}
          >
            Custom Parameters
          </button>
        </div>

        {/* Preset list OR custom inputs */}
        {!useCustom ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '1.5rem' }}>
            {DISRUPTION_PRESETS.map((preset, i) => (
              <button
                key={i}
                onClick={() => setSelectedPreset(i)}
                style={{
                  padding: '0.75rem 1rem',
                  background: selectedPreset === i ? 'rgba(239, 71, 111, 0.12)' : 'var(--bg-main)',
                  border: `1px solid ${selectedPreset === i ? 'var(--danger)' : 'var(--glass-border)'}`,
                  borderRadius: '6px',
                  color: 'var(--text-main)',
                  fontSize: '0.85rem',
                  fontWeight: selectedPreset === i ? 700 : 500,
                  cursor: 'pointer',
                  textAlign: 'left',
                  transition: 'all 0.15s ease',
                }}
              >
                {preset.label}
              </button>
            ))}
          </div>
        ) : (
          <div style={{ marginBottom: '1.5rem' }}>
            <div style={{ marginBottom: '1rem' }}>
              <label style={labelStyle}>Parameter</label>
              <select style={selectStyle} value={customParam} onChange={e => setCustomParam(e.target.value)}>
                <option value="wind_speed_kmh">Wind Speed (km/h)</option>
                <option value="wind_gusts_kmh">Wind Gusts (km/h)</option>
                <option value="precipitation_mm">Precipitation (mm)</option>
                <option value="temperature_c">Temperature (°C)</option>
                <option value="humidity_pct">Humidity (%)</option>
              </select>
            </div>
            <div>
              <label style={labelStyle}>Value</label>
              <input
                type="number"
                style={inputStyle}
                value={customValue}
                onChange={e => setCustomValue(e.target.value)}
                placeholder="Enter value..."
              />
            </div>
          </div>
        )}

        {/* Result message */}
        {result && (
          <div style={{
            padding: '0.75rem 1rem',
            background: result.success ? 'rgba(6, 214, 160, 0.08)' : 'rgba(239, 71, 111, 0.08)',
            border: `1px solid ${result.success ? 'var(--status-live)' : 'var(--danger)'}`,
            borderRadius: '6px',
            fontSize: '0.8rem',
            fontWeight: 600,
            color: 'var(--text-main)',
            marginBottom: '1rem',
          }}>
            {result.message}
          </div>
        )}

        {/* Actions */}
        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          <button
            onClick={handleSubmit}
            disabled={loading || !selectedNode}
            style={{
              flex: '1 1 100%',
              padding: '0.85rem',
              background: loading ? 'var(--glass-border)' : 'var(--danger)',
              color: '#fff',
              border: 'none',
              borderRadius: '6px',
              fontWeight: 800,
              fontSize: '0.85rem',
              cursor: loading ? 'wait' : 'pointer',
              opacity: loading ? 0.6 : 1,
            }}
          >
            {loading ? '💉 Injecting...' : '⚡ Inject Disruption'}
          </button>
          
          <button
            onClick={async () => {
              setLoading(true);
              try {
                const { clearDisruptions } = await import('../../services/api');
                await clearDisruptions();
                setResult({ success: true, message: '✅ All simulated disruptions cleared. Changes will reflect in the next auto-scan.' });
              } catch (e) {
                setResult({ success: false, message: `❌ Failed to clear: ${e.message}` });
              } finally {
                setLoading(false);
              }
            }}
            disabled={loading}
            style={{
              flex: 1,
              padding: '0.85rem 1.5rem',
              background: 'transparent',
              color: 'var(--warning)',
              border: '1px solid var(--warning)',
              borderRadius: '6px',
              fontWeight: 700,
              fontSize: '0.85rem',
              cursor: loading ? 'wait' : 'pointer',
              opacity: loading ? 0.6 : 1,
            }}
          >
            🧹 Clear All
          </button>
          
          <button
            onClick={onClose}
            disabled={loading}
            style={{
              flex: 1,
              padding: '0.85rem 1.5rem',
              background: 'transparent',
              color: 'var(--text-muted)',
              border: '1px solid var(--glass-border)',
              borderRadius: '6px',
              fontWeight: 700,
              fontSize: '0.85rem',
              cursor: loading ? 'wait' : 'pointer',
              opacity: loading ? 0.6 : 1,
            }}
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
