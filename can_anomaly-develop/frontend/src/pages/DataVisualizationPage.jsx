import React, { useState, useEffect } from 'react';
import StackedAreaChart from '../components/Charts/StackedAreaChart';

const stackKeys = [
  { key: 'normal', color: '#334155', label: 'Normal' },
  { key: 'dos',    color: '#ef4444', label: 'DoS' },
  { key: 'fuzzy',  color: '#f59e0b', label: 'Fuzzy' },
  { key: 'gear',   color: '#8b5cf6', label: 'Gear' },
  { key: 'rpm',    color: '#3b82f6', label: 'RPM' },
];

export default function DataVisualizationPage({
  analysisResult,
  analysisSessionId,
  downloadExport
}) {
  const [downloadMenu, setDownloadMenu] = useState(null);

  useEffect(() => {
    if (!downloadMenu) return;
    const handler = () => setDownloadMenu(null);
    document.addEventListener('click', handler, true);
    return () => document.removeEventListener('click', handler, true);
  }, [downloadMenu]);

  const card = { background: 'var(--bg-card)', border: '1px solid var(--border-slate)', borderRadius: '0.9rem', padding: '1.5rem' };
  const tl = (analysisResult && analysisResult.timeline) || [];

  if (!analysisResult) {
    return (
      <div className="tab-page-container">
        <div className="page-header">
          <h2>공격 유형별 타임라인 시각화</h2>
          <p>초당 Normal / DoS / Fuzzy / Gear / RPM 패킷 분포 — 실제 분석 데이터 기반</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '4rem', color: '#64748b', fontSize: '0.9rem', textAlign: 'center' }}>
          시각화할 분석 결과가 없습니다. 통합 관제에서 CAN 트래픽 파일을 업로드해 주세요.
        </div>
      </div>
    );
  }

  return (
    <div className="tab-page-container">
      <div className="page-header" style={{ position: 'relative', marginBottom: '1.5rem' }}>
        <h2>공격 유형별 타임라인 시각화</h2>
        <p>초당 Normal / DoS / Fuzzy / Gear / RPM 패킷 분포 — 실제 분석 데이터 기반</p>
        <div style={{ position: 'absolute', right: 0, top: 0 }}>
          <button
            onClick={(e) => { 
              e.stopPropagation(); 
              setDownloadMenu(prev => prev === 'visualization' ? null : 'visualization'); 
            }}
            className="pdf-download-btn vis-page-btn"
            style={{ gap: '6px' }}
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            <span>내보내기</span>
            <span style={{ fontSize: '10px' }}>{downloadMenu === 'visualization' ? '▲' : '▼'}</span>
          </button>
          
          {downloadMenu === 'visualization' && (
            <div style={{ 
              position: 'absolute', 
              right: 0, 
              top: '100%', 
              marginTop: '4px', 
              background: '#1e293b', 
              border: '1px solid #334155', 
              borderRadius: '8px', 
              boxShadow: '0 8px 24px rgba(0,0,0,0.4)', 
              zIndex: 100, 
              minWidth: '140px', 
              overflow: 'hidden' 
            }}>
              {[
                { label: 'PDF 리포트', kind: 'pdf', color: '#ef4444' },
                { label: 'CSV 다운로드', kind: 'csv', color: '#10b981' },
                { label: 'JSON 다운로드', kind: 'json', color: '#8b5cf6' },
              ].map(({ label, kind, color }) => (
                <button 
                  key={kind} 
                  onClick={() => { 
                    downloadExport(kind); 
                    setDownloadMenu(null); 
                  }}
                  style={{ 
                    display: 'flex', 
                    alignItems: 'center', 
                    gap: '8px', 
                    width: '100%', 
                    padding: '10px 14px', 
                    background: 'none', 
                    border: 'none', 
                    cursor: 'pointer', 
                    color: '#f1f5f9', 
                    fontSize: '0.82rem', 
                    fontWeight: 'bold', 
                    textAlign: 'left' 
                  }}
                  onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.07)'}
                  onMouseLeave={e => e.currentTarget.style.background = 'none'}
                >
                  <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: color, flexShrink: 0 }} />
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
        {/* 스택 영역 차트 컴포넌트 */}
        <div style={card}>
          <h4 style={{ margin: '0 0 1rem', fontSize: '0.95rem', color: 'var(--text-main)', fontWeight: 'bold' }}>
            초당 패킷 유형 분포 (Stacked Area)
          </h4>
          <StackedAreaChart analysisResult={analysisResult} />
        </div>

        {/* 요약 수치 카드 행 */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '0.75rem' }}>
          {stackKeys.map(({ key, color, label }) => {
            const total = tl.reduce((a, p) => a + (p[key] || 0), 0);
            return (
              <div key={key} style={{ ...card, padding: '1rem', borderTop: `3px solid ${color}` }}>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginBottom: '0.3rem' }}>{label}</div>
                <div style={{ fontSize: '1.3rem', fontWeight: 'bold', color, fontFamily: 'monospace' }}>
                  {total.toLocaleString()}
                </div>
                <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>패킷 합계</div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
