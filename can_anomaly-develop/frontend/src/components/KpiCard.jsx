import React from 'react';

export default function KpiCard({ title, value, icon, color = 'var(--text-main)' }) {
  return (
    <div className="metric-box" style={{ flex: 1, minWidth: '130px' }}>
      {icon && (
        <div className="metric-box-icon" style={{ flexShrink: 0 }}>
          {icon}
        </div>
      )}
      <div className="metric-box-text">
        <span className="label" style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          {title}
        </span>
        <span className="value" style={{ fontSize: '1.2rem', fontWeight: '800', color: color, fontFamily: 'monospace' }}>
          {value}
        </span>
      </div>
    </div>
  );
}
