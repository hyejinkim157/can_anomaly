import React from 'react';

const ATTACK_COLORS = { Normal: '#334155', DoS: '#ef4444', Fuzzy: '#f59e0b', Gear: '#8b5cf6', RPM: '#3b82f6' };
const ATTACK_TYPES = ['DoS', 'Fuzzy', 'Gear', 'RPM'];

export default function AttackDonutChart({ analysisResult }) {
  const getClassDist = () => {
    const out = { Normal: 0, DoS: 0, Fuzzy: 0, Gear: 0, RPM: 0 };
    const cd = analysisResult?.class_dist || [];
    cd.forEach(({ label, count }) => {
      if (label in out) out[label] += (count || 0);
      else if (label === 'ForceNeutral') out.Gear += (count || 0);
    });
    return out;
  };

  const fmtCount = (n) => (n > 10000 ? `${(n / 1000).toFixed(1)}k` : `${n}`);

  const dist = getClassDist();
  const total = Object.values(dist).reduce((a, b) => a + b, 0);
  const C = 2 * Math.PI * 40; // 둘레 ≒ 251.3
  let acc = 0; // 누적 비율

  return (
    <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '1.5rem' }}>
      <div style={{ position: 'relative', width: '120px', height: '120px', flexShrink: 0 }}>
        <svg width="120" height="120" viewBox="0 0 100 100" style={{ transform: 'rotate(-90deg)' }}>
          <circle cx="50" cy="50" r="40" fill="transparent" stroke="#334155" strokeWidth="12" />
          {ATTACK_TYPES.map((type) => {
            const v = dist[type] || 0;
            const frac = total > 0 ? v / total : 0;
            const seg = frac > 0 ? (
              <circle
                key={type}
                cx="50" cy="50" r="40" fill="transparent"
                stroke={ATTACK_COLORS[type]} strokeWidth="12"
                strokeDasharray={`${frac * C} ${C}`}
                transform={`rotate(${acc * 360} 50 50)`}
                style={{ transition: 'stroke-dasharray 0.3s ease' }}
              />
            ) : null;
            acc += frac;
            return seg;
          })}
        </svg>
        <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', textAlign: 'center' }}>
          <span style={{ fontSize: '0.65rem', color: '#94a3b8', display: 'block' }}>TOTAL</span>
          <span style={{ fontSize: '0.95rem', fontWeight: 'bold', color: '#f8fafc' }}>{fmtCount(total)}</span>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem', flex: 1, minWidth: '160px' }}>
        {['Normal', ...ATTACK_TYPES].map((type) => {
          const v = dist[type] || 0;
          const pct = total > 0 ? ((v / total) * 100).toFixed(1) : '0.0';
          return (
            <div key={type} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.05)', paddingBottom: '4px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: ATTACK_COLORS[type] }}></div>
                <span style={{ fontSize: '0.8rem', color: type === 'Normal' ? '#94a3b8' : ATTACK_COLORS[type], fontWeight: type === 'Normal' ? 'normal' : 'bold' }}>
                  {type === 'Normal' ? '정상 (Normal)' : type}
                </span>
              </div>
              <span style={{ fontSize: '0.8rem', fontWeight: 'bold', color: '#f8fafc' }}>
                {pct}% <span style={{ color: '#64748b', fontSize: '0.7rem' }}>({fmtCount(v)})</span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
