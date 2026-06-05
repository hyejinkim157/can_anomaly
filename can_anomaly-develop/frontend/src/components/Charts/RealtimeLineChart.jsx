import React, { useRef, useEffect } from 'react';

const ATTACK_COLORS = { Normal: '#334155', DoS: '#ef4444', Fuzzy: '#f59e0b', Gear: '#8b5cf6', RPM: '#3b82f6' };
const ATTACK_TYPES = ['DoS', 'Fuzzy', 'Gear', 'RPM'];
const TIMELINE_KEY = { DoS: 'dos', Fuzzy: 'fuzzy', Gear: 'gear', RPM: 'rpm' };

const getBucketSize = (totalSec) => {
  if (totalSec < 60)   return 1;
  if (totalSec < 600)  return 4;
  if (totalSec < 1800) return 10;
  if (totalSec < 3600) return 15;
  return 30;
};

export default function RealtimeLineChart({ bucketedTimeline, playbackCount }) {
  const chartScrollRef = useRef(null);

  useEffect(() => {
    if (chartScrollRef.current) {
      chartScrollRef.current.scrollLeft = chartScrollRef.current.scrollWidth;
    }
  }, [playbackCount]);

  const tl = bucketedTimeline.slice(0, playbackCount);
  const fullTl = bucketedTimeline;
  const maxVal = Math.max(1, ...fullTl.map(p => Math.max(p.dos || 0, p.fuzzy || 0, p.gear || 0, p.rpm || 0)));

  const totalSec = fullTl.length > 0 ? (fullTl[fullTl.length - 1].timestamp_sec ?? fullTl.length) : 0;
  const bktSize = getBucketSize(totalSec);
  const yAxisLabel = bktSize <= 1 ? '초당 공격 건수 (유형별)' : `${bktSize}초 구간별 공격 건수 (유형별)`;

  // 픽셀 좌표 상수
  const ML = 46;   // 왼쪽 여백
  const MR = 16;   // 오른쪽 여백
  const MT = 24;   // 위쪽 여백
  const MB = 40;   // 아래쪽 여백
  const CH = 150;  // 차트 높이
  const PX_PER_PT = 16; // 포인트당 픽셀 폭
  const svgW = Math.max(500, tl.length * PX_PER_PT + ML + MR);
  const svgH = MT + CH + MB;

  const xPx = (i) => ML + i * PX_PER_PT;
  const yPx = (v) => MT + CH - ((v || 0) / maxVal) * CH;

  // X축 레이블 간격: 최소 60px 간격 확보
  const labelInterval = Math.max(1, Math.ceil(60 / PX_PER_PT));

  // Y축 눈금 (5단계)
  const yTicks = [0, 1, 2, 3, 4].map(k => ({
    v: Math.round((k / 4) * maxVal),
    y: yPx(Math.round((k / 4) * maxVal)),
  }));

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '4px' }}>
      {/* Y축 타이틀 */}
      <div style={{ fontSize: '0.62rem', color: '#64748b', fontWeight: 'bold', paddingLeft: `${ML}px` }}>
        ▼ {yAxisLabel}
      </div>

      {/* 스크롤 컨테이너 */}
      <div
        ref={chartScrollRef}
        className="force-chart-scrollbar"
        style={{ overflowX: 'auto', overflowY: 'visible', width: '100%' }}
      >
        <style>{`
          .force-chart-scrollbar { scrollbar-color: #64748b #0f172a !important; scrollbar-width: auto !important; }
          .force-chart-scrollbar::-webkit-scrollbar { height: 10px !important; display: block !important; }
          .force-chart-scrollbar::-webkit-scrollbar-track { background: #0f172a !important; border-radius: 4px !important; }
          .force-chart-scrollbar::-webkit-scrollbar-thumb { background: #64748b !important; border-radius: 4px !important; border: 2px solid #0f172a !important; }
          .force-chart-scrollbar::-webkit-scrollbar-thumb:hover { background: #94a3b8 !important; }
        `}</style>

        <svg
          width={svgW}
          height={svgH}
          viewBox={`0 0 ${svgW} ${svgH}`}
          style={{ display: 'block' }}
        >
          {/* Y축 선 */}
          <line x1={ML} y1={MT} x2={ML} y2={MT + CH} stroke="#475569" strokeWidth="1.5" />

          {/* Y축 눈금 & 가로 모눈선 */}
          {yTicks.map(({ v, y }, idx) => (
            <g key={`ytick-${idx}`}>
              <line x1={ML - 5} y1={y} x2={svgW - MR} y2={y} stroke="rgba(148,163,184,0.2)" strokeWidth="1" />
              <line x1={ML - 5} y1={y} x2={ML} y2={y} stroke="#475569" strokeWidth="1.5" />
              <text x={ML - 8} y={y + 4} fontSize="12" fill="#cbd5e1" textAnchor="end" fontWeight="600">{v}</text>
            </g>
          ))}

          {/* X축 선 */}
          <line x1={ML} y1={MT + CH} x2={svgW - MR} y2={MT + CH} stroke="#475569" strokeWidth="1.5" />

          {/* 공격 유형별 라인 */}
          {ATTACK_TYPES.map(type => {
            const k = TIMELINE_KEY[type];
            if (tl.length < 2) return null;
            const d = tl.map((p, i) => `${i === 0 ? 'M' : 'L'}${xPx(i).toFixed(1)},${yPx(p[k]).toFixed(1)}`).join(' ');
            return <path key={`line-${type}`} d={d} fill="none" stroke={ATTACK_COLORS[type]} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" opacity="0.95" />;
          })}

          {/* 공격 발생 지점 강조 점 */}
          {ATTACK_TYPES.map(type => {
            const k = TIMELINE_KEY[type];
            return tl.map((p, i) => p[k] > 0 ? (
              <circle key={`dot-${type}-${i}`} cx={xPx(i)} cy={yPx(p[k])} r="3.5" fill={ATTACK_COLORS[type]} stroke="#0f172a" strokeWidth="1.2" />
            ) : null);
          })}

          {/* X축 눈금 & 레이블 */}
          {tl.map((p, i) => {
            const isLast = i === tl.length - 1;
            if (i !== 0 && i % labelInterval !== 0 && !isLast) return null;
            const x = xPx(i);
            const sec = Math.round(p.timestamp_sec ?? i * bktSize);
            return (
              <g key={`xtick-${i}`}>
                <line x1={x} y1={MT + CH} x2={x} y2={MT + CH + 6} stroke="#64748b" strokeWidth="1.5" />
                <rect x={x - 16} y={MT + CH + 10} width="32" height="16" fill="rgba(15,23,42,0.7)" rx="3" />
                <text x={x} y={MT + CH + 22} fontSize="11" fill="#f1f5f9" textAnchor="middle" fontWeight="bold">
                  {sec}s
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* 범례 (Legend) */}
      <div style={{
        display: 'flex',
        justifyContent: 'flex-end',
        gap: '12px',
        marginRight: `${MR}px`,
        marginTop: '6px',
        fontSize: '0.75rem',
        fontWeight: 'bold',
        fontFamily: 'sans-serif'
      }}>
        {ATTACK_TYPES.map(type => (
          <div key={type} style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <span style={{
              display: 'inline-block',
              width: '10px',
              height: '10px',
              borderRadius: '2px',
              backgroundColor: ATTACK_COLORS[type]
            }} />
            <span style={{ color: '#cbd5e1' }}>{type}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
