import React from 'react';

export default function KpiCard({ title, value, subtext, icon, color = 'var(--text-main)', borderTopColor }) {
  const cardStyle = {
    background: '#ffffff',
    border: '1px solid var(--border-slate)',
    borderRadius: '0.9rem',
    padding: '1.25rem',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'space-between',
    boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.05), 0 2px 4px -1px rgba(0, 0, 0, 0.03)',
    flex: 1,
    minWidth: '150px',
    ...(borderTopColor && { borderTop: `3px solid ${borderTopColor}` })
  };

  return (
    <div style={cardStyle}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>{title}</span>
        {icon && <span style={{ color: borderTopColor || 'var(--text-muted)', display: 'flex', alignItems: 'center' }}>{icon}</span>}
      </div>
      <div style={{ fontSize: '1.5rem', fontWeight: 'bold', color: color, fontFamily: 'monospace' }}>
        {value}
      </div>
      {subtext && (
        <span style={{ fontSize: '0.65rem', color: '#94a3b8', marginTop: '0.25rem' }}>{subtext}</span>
      )}
    </div>
  );
}
