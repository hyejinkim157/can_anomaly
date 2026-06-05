import React from 'react';

const W = 700; 
const H = 260; 
const PAD_L = 48; 
const PAD_B = 32; 
const PAD_T = 16;
const plotW = W - PAD_L - 20;
const plotH = H - PAD_B - PAD_T;

const stackKeys = [
  { key: 'normal', color: '#334155' },
  { key: 'dos',    color: '#ef4444' },
  { key: 'fuzzy',  color: '#f59e0b' },
  { key: 'gear',   color: '#8b5cf6' },
  { key: 'rpm',    color: '#3b82f6' },
];

const labelNames = { normal: 'Normal', dos: 'DoS', fuzzy: 'Fuzzy', gear: 'Gear', rpm: 'RPM' };

export default function StackedAreaChart({ analysisResult }) {
  const tl = (analysisResult && analysisResult.timeline) || [];

  if (tl.length === 0) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '4rem', color: '#64748b', fontSize: '0.9rem', textAlign: 'center' }}>
        데이터가 충분하지 않아 시각화를 표시할 수 없습니다.
      </div>
    );
  }

  const maxTotal = Math.max(1, ...tl.map(p => p.total_count || 0));
  const xOf = (i) => PAD_L + (i / Math.max(1, tl.length - 1)) * plotW;
  const yOf = (v) => PAD_T + plotH - (v / maxTotal) * plotH;

  const stackedPaths = (() => {
    if (tl.length < 2) return [];
    return stackKeys.map(({ key, color }, si) => {
      const lowerKeys = stackKeys.slice(0, si).map(s => s.key);
      const lower = (pt) => lowerKeys.reduce((a, k) => a + (pt[k] || 0), 0);
      const upper = (pt) => lower(pt) + (pt[key] || 0);

      const top = tl.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(upper(pt)).toFixed(1)}`).join(' ');
      const bot = [...tl].reverse().map((pt, i, arr) => {
        const origI = arr.length - 1 - i;
        return `L ${xOf(origI).toFixed(1)} ${yOf(lower(pt)).toFixed(1)}`;
      }).join(' ');
      return { path: `${top} ${bot} Z`, color };
    });
  })();

  const xLabels = (() => {
    if (tl.length === 0) return [];
    const step = Math.max(1, Math.floor(tl.length / 8));
    const idxs = [];
    for (let i = 0; i < tl.length; i += step) idxs.push(i);
    if (idxs[idxs.length - 1] !== tl.length - 1) idxs.push(tl.length - 1);
    return idxs.map(i => ({ i, label: tl[i].timestamp_sec.toFixed(0) + 's' }));
  })();

  return (
    <div style={{ width: '100%' }}>
      <div style={{ overflowX: 'auto' }}>
        <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ minWidth: '400px', display: 'block' }}>
          {/* 배경 그리드 */}
          {[0, 0.25, 0.5, 0.75, 1].map((r, i) => {
            const y = PAD_T + plotH * (1 - r);
            return (
              <g key={i}>
                <line x1={PAD_L} y1={y} x2={PAD_L + plotW} y2={y} stroke="#e2e8f0" strokeWidth="1" />
                <text x={PAD_L - 4} y={y + 4} textAnchor="end" fontSize="10" fill="#94a3b8">
                  {Math.round(maxTotal * r)}
                </text>
              </g>
            );
          })}

          {/* 스택 영역 */}
          {stackedPaths.map(({ path, color }, i) => (
            <path key={i} d={path} fill={color} opacity="0.75" />
          ))}

          {/* x축 */}
          <line x1={PAD_L} y1={PAD_T + plotH} x2={PAD_L + plotW} y2={PAD_T + plotH} stroke="#cbd5e1" strokeWidth="1" />
          {xLabels.map(({ i, label }) => (
            <text key={i} x={xOf(i)} y={PAD_T + plotH + 18} textAnchor="middle" fontSize="10" fill="#94a3b8">{label}</text>
          ))}

          {/* y축 레이블 */}
          <text x={PAD_L - 36} y={PAD_T + plotH / 2} textAnchor="middle" fontSize="10" fill="#94a3b8" transform={`rotate(-90, ${PAD_L - 36}, ${PAD_T + plotH / 2})`}>패킷 수</text>
        </svg>
      </div>

      {/* 범례 */}
      <div style={{ display: 'flex', gap: '1.2rem', flexWrap: 'wrap', marginTop: '0.75rem', paddingTop: '0.75rem', borderTop: '1px solid #f1f5f9' }}>
        {stackKeys.map(({ key, color }) => (
          <span key={key} style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.78rem', color: '#475569' }}>
            <span style={{ display: 'inline-block', width: '12px', height: '12px', borderRadius: '2px', background: color, opacity: 0.85 }} />
            {labelNames[key]}
          </span>
        ))}
      </div>
    </div>
  );
}
