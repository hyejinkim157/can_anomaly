import React, { useState, useEffect } from 'react';

const ATTACK_COLORS = { Normal: '#334155', DoS: '#ef4444', Fuzzy: '#f59e0b', Gear: '#8b5cf6', RPM: '#3b82f6' };
const ATTACK_TYPE_OPTIONS = ['', 'DoS', 'Fuzzy', 'Gear', 'RPM'];
const ANOMALY_PAGE_SIZE = 50;

export default function DetailAnalysisPage({
  analysisSessionId,
  anomalyItems,
  anomalyTotal,
  anomalyPage,
  setAnomalyPage,
  anomalyFilter,
  setAnomalyFilter,
  anomalyLoading,
  loadAnomalies,
  downloadExport,
  downloadingKind,
}) {
  const [downloadMenu, setDownloadMenu] = useState(null);

  useEffect(() => {
    if (!downloadMenu) return;
    const handler = () => setDownloadMenu(null);
    document.addEventListener('click', handler, true);
    return () => document.removeEventListener('click', handler, true);
  }, [downloadMenu]);

  useEffect(() => {
    if (analysisSessionId && anomalyItems.length === 0 && !anomalyLoading && typeof loadAnomalies === 'function') {
      loadAnomalies(analysisSessionId, anomalyPage, anomalyFilter);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [analysisSessionId]);

  const card = { background: 'var(--bg-card)', border: '1px solid var(--border-slate)', borderRadius: '0.9rem', padding: '1.5rem' };
  const totalPages = Math.ceil(anomalyTotal / ANOMALY_PAGE_SIZE);

  if (!analysisSessionId) {
    return (
      <div className="tab-page-container">
        <div className="page-header">
          <h2>첨부 파일 상세 분석</h2>
          <p>업로드 파일에서 탐지된 공격 패킷 목록을 확인합니다.</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '4rem', color: '#64748b', fontSize: '0.9rem', textAlign: 'center' }}>
          분석 결과가 없습니다. 통합 관제에서 CAN 트래픽 파일을 업로드해 주세요.
        </div>
      </div>
    );
  }

  return (
    <div className="tab-page-container">
      <div className="page-header" style={{ position: 'relative', marginBottom: '1.5rem' }}>
        <h2>첨부 파일 상세 분석</h2>
        <p>탐지된 공격 패킷 목록 — 총 {anomalyTotal.toLocaleString()}건</p>
        <div style={{ position: 'absolute', right: 0, top: 0 }}>
          <button
            onClick={(e) => {
              e.stopPropagation();
              if (!downloadingKind) setDownloadMenu(prev => prev === 'anomaly' ? null : 'anomaly');
            }}
            className="pdf-download-btn vis-page-btn"
            style={{ gap: '6px', opacity: downloadingKind ? 0.6 : 1, cursor: downloadingKind ? 'not-allowed' : 'pointer' }}
            disabled={!!downloadingKind}
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            <span>{downloadingKind ? `${downloadingKind.toUpperCase()} 생성 중...` : '내보내기'}</span>
            {!downloadingKind && <span style={{ fontSize: '10px' }}>{downloadMenu === 'anomaly' ? '▲' : '▼'}</span>}
          </button>
          
          {downloadMenu === 'anomaly' && (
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

      {/* 필터 + 페이지 컨트롤 */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <span style={{ fontSize: '0.8rem', color: 'var(--text-main)', fontWeight: 'bold' }}>공격 유형</span>
          <select
            value={anomalyFilter}
            onChange={(e) => {
              const f = e.target.value;
              setAnomalyFilter(f);
              setAnomalyPage(0);
              loadAnomalies(analysisSessionId, 0, f);
            }}
            style={{ 
              fontSize: '0.8rem', 
              border: '1px solid var(--border-slate)', 
              borderRadius: '0.4rem', 
              padding: '0.3rem 0.6rem', 
              color: 'var(--text-main)', 
              background: 'var(--bg-main)', 
              cursor: 'pointer' 
            }}
          >
            {ATTACK_TYPE_OPTIONS.map(o => (
              <option key={o} value={o}>{o || '전체'}</option>
            ))}
          </select>
        </div>
        <button
          onClick={() => loadAnomalies(analysisSessionId, anomalyPage, anomalyFilter)}
          style={{ 
            fontSize: '0.78rem', 
            padding: '0.3rem 0.8rem', 
            borderRadius: '0.4rem', 
            border: '1px solid var(--border-slate)', 
            background: 'var(--bg-main)', 
            color: 'var(--color-primary)', 
            cursor: 'pointer', 
            fontWeight: 'bold' 
          }}
        >
          새로고침
        </button>
        {anomalyLoading && <span style={{ fontSize: '0.75rem', color: '#64748b' }}>불러오는 중…</span>}
      </div>

      {/* 패킷 테이블 */}
      <div style={{ ...card, padding: '0', overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
          <thead>
            <tr style={{ background: 'var(--bg-main)', borderBottom: '2px solid var(--border-slate)' }}>
              <th style={{ padding: '0.75rem 1rem', textAlign: 'left', fontWeight: 'bold', color: 'var(--text-muted)', width: '140px' }}>시각 (초)</th>
              <th style={{ padding: '0.75rem 1rem', textAlign: 'left', fontWeight: 'bold', color: 'var(--text-muted)' }}>파일명</th>
              <th style={{ padding: '0.75rem 1rem', textAlign: 'left', fontWeight: 'bold', color: 'var(--text-muted)', width: '110px' }}>공격 유형</th>
            </tr>
          </thead>
          <tbody>
            {anomalyItems.length === 0 ? (
              <tr>
                <td colSpan={3} style={{ padding: '2rem', textAlign: 'center', color: '#94a3b8', fontSize: '0.85rem' }}>
                  {anomalyLoading ? '불러오는 중…' : '데이터가 없습니다. 새로고침 버튼을 눌러주세요.'}
                </td>
              </tr>
            ) : (
              anomalyItems.map((item, i) => (
                <tr key={i} style={{ borderBottom: '1px solid var(--border-slate)', background: i % 2 === 0 ? 'var(--bg-card)' : 'rgba(255, 255, 255, 0.015)' }}>
                  <td style={{ padding: '0.6rem 1rem', fontFamily: 'monospace', color: 'var(--text-main)' }}>
                    {item.timestamp_sec.toFixed(4)}
                  </td>
                  <td style={{ padding: '0.6rem 1rem', color: 'var(--text-main)', maxWidth: '300px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {item.source_file || '-'}
                  </td>
                  <td style={{ padding: '0.6rem 1rem' }}>
                    <span style={{
                      display: 'inline-block', padding: '0.2rem 0.6rem', borderRadius: '0.3rem', fontSize: '0.75rem', fontWeight: 'bold',
                      background: `${(ATTACK_COLORS[item.attack_type] || '#94a3b8')}22`,
                      color: ATTACK_COLORS[item.attack_type] || '#475569',
                      border: `1px solid ${(ATTACK_COLORS[item.attack_type] || '#94a3b8')}55`,
                    }}>
                      {item.attack_type}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* 페이지네이션 */}
      {totalPages > 1 && (
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '0.75rem', marginTop: '1rem' }}>
          <button
            disabled={anomalyPage === 0}
            onClick={() => {
              const p = anomalyPage - 1;
              setAnomalyPage(p);
              loadAnomalies(analysisSessionId, p, anomalyFilter);
            }}
            style={{ 
              padding: '0.35rem 0.9rem', 
              borderRadius: '0.4rem', 
              border: '1px solid var(--border-slate)', 
              background: anomalyPage === 0 ? 'var(--bg-main)' : 'var(--bg-card)', 
              color: anomalyPage === 0 ? 'var(--text-muted)' : 'var(--text-main)', 
              cursor: anomalyPage === 0 ? 'default' : 'pointer', 
              fontSize: '0.8rem' 
            }}
          >
            이전
          </button>
          <span style={{ fontSize: '0.8rem', color: 'var(--text-main)' }}>
            {anomalyPage + 1} / {totalPages} 페이지 ({anomalyTotal.toLocaleString()}건)
          </span>
          <button
            disabled={anomalyPage >= totalPages - 1}
            onClick={() => {
              const p = anomalyPage + 1;
              setAnomalyPage(p);
              loadAnomalies(analysisSessionId, p, anomalyFilter);
            }}
            style={{ 
              padding: '0.35rem 0.9rem', 
              borderRadius: '0.4rem', 
              border: '1px solid var(--border-slate)', 
              background: anomalyPage >= totalPages - 1 ? 'var(--bg-main)' : 'var(--bg-card)', 
              color: anomalyPage >= totalPages - 1 ? 'var(--text-muted)' : 'var(--text-main)', 
              cursor: anomalyPage >= totalPages - 1 ? 'default' : 'pointer', 
              fontSize: '0.8rem' 
            }}
          >
            다음
          </button>
        </div>
      )}
    </div>
  );
}
