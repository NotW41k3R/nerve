import React from 'react';

export default function CascadeDebt({ debtData = [] }) {
  if (!debtData || debtData.length === 0) return null;

  // Take top 5
  const topRisks = debtData.slice(0, 5);

  return (
    <div className="cascade-panel">
      <div className="cascade-header">
        <h3>Cascade Debt Leaderboard</h3>
        <p className="subtitle">Most fragile nodes globally (R0 Contagion Score)</p>
      </div>

      <div className="cascade-list">
        {topRisks.map((node, idx) => (
          <div key={node.node_id} className="cascade-item">
            <div className="cascade-rank">#{idx + 1}</div>
            
            <div className="cascade-info">
              <div className="cascade-name-row">
                <span className="c-name">{node.node_name}</span>
                <span className="c-id">{node.node_id}</span>
              </div>
              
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
            </div>

            <div className="cascade-score-box">
              <div className="score-val">{node.cascade_debt.toFixed(1)}</div>
              <div className="score-label">R0 Score</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
