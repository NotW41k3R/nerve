import React from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
} from 'recharts';

export default function RiskHorizon({ riskData = [], shipment = null }) {
  if (!riskData || riskData.length === 0) return null;

  const isShipmentMode = !!shipment;

  // Pick line color based on current (Now) risk level
  const nowRisk = riskData[0]?.probability ?? 0;
  const lineColor = nowRisk >= 60 ? '#ef4444'   // red — high risk
                  : nowRisk >= 30 ? '#f59e0b'   // amber — medium
                  :                 '#10b981';  // green — low

  return (
    <div className="risk-horizon-panel">
      <div className="risk-header">
        {isShipmentMode ? (
          <>
            <div className="risk-mode-badge">
              <span className="risk-mode-dot" style={{ background: lineColor }} />
              Shipment {shipment.id}
            </div>
            <h3>Risk Horizon Forecast</h3>
            <p className="subtitle">
              {shipment.status === 'delayed'
                ? `Delayed · ${shipment.cargo_type?.replace(/_/g, ' ')}`
                : `${shipment.status?.replace(/_/g, ' ')} · ${shipment.cargo_type?.replace(/_/g, ' ')}`
              }
              {' · '}Priority: <strong>{shipment.priority}</strong>
            </p>
          </>
        ) : (
          <>
            <h3>Risk Horizon Forecast</h3>
            <p className="subtitle">Network disruption probability over time</p>
          </>
        )}
      </div>

      <div className="risk-chart-container">
        <ResponsiveContainer width="100%" height={120}>
          <LineChart data={riskData} margin={{ top: 8, right: 10, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
            <XAxis
              dataKey="time"
              stroke="var(--text-muted)"
              fontSize={11}
              tickLine={false}
              axisLine={{ stroke: 'var(--border-subtle)' }}
            />
            <YAxis
              stroke="var(--text-muted)"
              fontSize={11}
              tickLine={false}
              axisLine={false}
              domain={[0, 100]}
              tickFormatter={(val) => `${val}%`}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: 'var(--bg-card)',
                border: '1px solid var(--border-subtle)',
                borderRadius: '8px',
                fontSize: '12px',
                color: 'var(--text-primary)',
              }}
              formatter={(value) => [`${value}%`, isShipmentMode ? `${shipment.id} Risk` : 'Probability']}
            />
            {/* Reference bands */}
            {isShipmentMode && (
              <>
                <ReferenceLine y={60} stroke="rgba(239,68,68,0.2)"  strokeDasharray="4 4" />
                <ReferenceLine y={30} stroke="rgba(245,158,11,0.2)" strokeDasharray="4 4" />
              </>
            )}
            <Line
              type="monotone"
              dataKey="probability"
              stroke={lineColor}
              strokeWidth={2.5}
              dot={{ fill: lineColor, strokeWidth: 2, r: 3 }}
              activeDot={{ r: 5, fill: '#fff', stroke: lineColor }}
              animationDuration={800}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* Risk level label when in shipment mode */}
      {isShipmentMode && (
        <div className="risk-level-label" style={{ color: lineColor }}>
          {nowRisk >= 60 ? '⚠ High Risk Shipment'
          : nowRisk >= 30 ? '⚡ Moderate Risk'
          :                 '✓ Low Risk'}
          <span className="risk-level-pct"> — {nowRisk}% now</span>
        </div>
      )}
    </div>
  );
}
