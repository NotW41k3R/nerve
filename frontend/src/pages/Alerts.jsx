import React from 'react';
import { useNetwork } from '../context/NetworkContext';
import { AlertTriangle, ShieldAlert } from 'lucide-react';

export default function Alerts() {
  const { alerts } = useNetwork();

  return (
    <div className="animate-slide-up" style={{ padding: '2rem', maxWidth: '1000px', margin: '0 auto' }}>
      <h1 style={{ fontSize: '1.5rem', fontWeight: 900, marginBottom: '1.5rem', color: 'var(--text-main)' }}>Active Alerts</h1>

      {alerts.length === 0 ? (
        <div className="glass-panel" style={{ padding: '3rem', textAlign: 'center' }}>
          <ShieldAlert size={40} style={{ color: 'var(--status-live)', opacity: 0.3, marginBottom: '1rem' }} />
          <div style={{ fontWeight: 700, color: 'var(--text-main)' }}>No active alerts</div>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Use the "Simulate Disruption" button in the Topbar to inject weather events.</p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {alerts.map((alert, i) => (
            <div key={alert.id || i} className="glass-panel" style={{ padding: '1.25rem', borderLeft: `4px solid ${alert.severity === 'CRITICAL' ? 'var(--danger)' : 'var(--warning)'}` }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <AlertTriangle size={16} style={{ color: alert.severity === 'CRITICAL' ? 'var(--danger)' : 'var(--warning)' }} />
                  <span style={{ fontWeight: 800, fontSize: '0.9rem', color: 'var(--text-main)' }}>{alert.node_name}</span>
                  <span className={`badge ${alert.severity === 'CRITICAL' ? 'red' : 'amber'}`} style={{ fontSize: '0.6rem' }}>{alert.severity}</span>
                </div>
                <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>+{alert.estimated_delay_hrs}h delay</span>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                {alert.reasons?.map((r, idx) => (
                  <span key={idx} style={{ padding: '0.2rem 0.5rem', background: 'rgba(255,255,255,0.05)', borderRadius: '3px', fontSize: '0.7rem', color: 'var(--text-muted)' }}>{r}</span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
