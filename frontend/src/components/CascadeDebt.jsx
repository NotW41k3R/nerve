import React from 'react';

const RANK_COLORS = ['#ef4444', '#f97316', '#f59e0b', '#eab308', '#84cc16'];

export default function CascadeDebt({ debtData = [], compact = false }) {
  if (!debtData || debtData.length === 0) return null;

  const topRisks = debtData.slice(0, 5);
  const maxScore = topRisks[0]?.cascade_debt || 1;

  return (
    <div className={`cascade-panel${compact ? ' cascade-compact' : ''}`}>
      <div className="cascade-header">
        <h3>Cascade Debt</h3>
        {!compact && <p className="subtitle">Most fragile nodes (R0 Contagion Score)</p>}
      </div>

      <div className="cascade-list">
        {topRisks.map((node, idx) => {
          const color  = RANK_COLORS[idx] || '#64748b';
          const barPct = Math.min(100, (node.cascade_debt / maxScore) * 100);

          return (
            <div key={node.node_id} className={`cascade-item${compact ? ' cascade-item-compact' : ''}`}>
              <div className="cascade-rank" style={{ color }}>#{idx + 1}</div>

              <div className="cascade-info">
                <div className="cascade-name-row">
                  <span className="c-name">{node.node_name}</span>
                  {!compact && <span className="c-id">{node.node_id}</span>}
                </div>

                <div className="cascade-bar">
                  <div
                    className="cascade-bar-fill"
                    style={{ width: `${barPct}%`, background: color }}
                  />
                </div>

                {!compact && (
                  <div className="cascade-metrics">
                    <div className="metric">
                      <span className="metric-label">Util: </span>
                      <span className={`metric-val ${node.utilization_pct > 80 ? 'critical' : ''}`}>
                        {node.utilization_pct}%
                      </span>
                    </div>
                    <div className="metric">
                      <span className="metric-label">Centrality: </span>
                      <span className="metric-val">{node.centrality}</span>
                    </div>
                  </div>
                )}
              </div>

              <div className="cascade-score-box" style={{ borderColor: `${color}44` }}>
                <div className="score-val" style={{ color }}>{node.cascade_debt.toFixed(1)}</div>
                <div className="score-label">R0</div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
