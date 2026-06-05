import React, { useState } from 'react';
import AttackDonutChart from '../components/Charts/AttackDonutChart';

export default function TrafficMonitoringPage({ analysisResult }) {
  const [currentPage, setCurrentPage] = useState(0);
  const pageSize = 50;

  const ATTACK_COLORS = { Normal: '#334155', DoS: '#ef4444', Fuzzy: '#f59e0b', Gear: '#8b5cf6', RPM: '#3b82f6' };

  const fmtCount = (n) => (n > 10000 ? `${(n / 1000).toFixed(1)}k` : `${n}`);

  if (!analysisResult) {
    return (
      <div className="tab-page-container">
        <div className="page-header">
          <h2>CAN 트래픽 모니터링</h2>
          <p>현대자동차 ccOS 차량 전장 네트워크 유입 패킷 실시간 복조 및 검사 패널</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '4rem', color: '#64748b', fontSize: '0.9rem', textAlign: 'center' }}>
          분석된 데이터가 없습니다. 통합 관제에서 CAN 트래픽 파일을 업로드해 주세요.
        </div>
      </div>
    );
  }

  const timeline = analysisResult.timeline || [];
  const totalPages = Math.ceil(timeline.length / pageSize);
  const displayedTimeline = timeline.slice(currentPage * pageSize, (currentPage + 1) * pageSize);

  return (
    <div className="tab-page-container">
      <div className="page-header">
        <h2>CAN 트래픽 모니터링</h2>
        <p>현대자동차 ccOS 차량 전장 네트워크 유입 패킷 실시간 복조 및 검사 패널</p>
      </div>

      <div className="traffic-analyzer-grid">
        {/* 1초 단위 집계 스트림 테이블 */}
        <div className="traffic-table-card">
          <h4>1초 단위 트래픽 집계 (Per-Second Stream)</h4>
          <div className="table-scroll-container" style={{ height: '450px' }}>
            <table className="can-traffic-table">
              <thead>
                <tr>
                  <th>시간(초)</th>
                  <th>총 패킷</th>
                  <th style={{ color: ATTACK_COLORS.DoS }}>DoS</th>
                  <th style={{ color: ATTACK_COLORS.Fuzzy }}>Fuzzy</th>
                  <th style={{ color: ATTACK_COLORS.Gear }}>Gear</th>
                  <th style={{ color: ATTACK_COLORS.RPM }}>RPM</th>
                  <th>상태</th>
                </tr>
              </thead>
              <tbody>
                {displayedTimeline.map((pt, idx) => {
                  const absoluteIndex = currentPage * pageSize + idx;
                  const isAttack = (pt.attack_count || 0) > 0;
                  return (
                    <tr key={absoluteIndex} className={isAttack ? 'attack-row-glow' : 'normal-row'}>
                      <td className="font-mono">{Math.round(pt.timestamp_sec ?? absoluteIndex)}s</td>
                      <td className="font-mono">{pt.total_count ?? 0}</td>
                      <td className="font-mono" style={{ color: pt.dos > 0 ? ATTACK_COLORS.DoS : '#94a3b8', fontWeight: pt.dos > 0 ? 'bold' : 'normal' }}>{pt.dos ?? 0}</td>
                      <td className="font-mono" style={{ color: pt.fuzzy > 0 ? ATTACK_COLORS.Fuzzy : '#94a3b8', fontWeight: pt.fuzzy > 0 ? 'bold' : 'normal' }}>{pt.fuzzy ?? 0}</td>
                      <td className="font-mono" style={{ color: pt.gear > 0 ? ATTACK_COLORS.Gear : '#94a3b8', fontWeight: pt.gear > 0 ? 'bold' : 'normal' }}>{pt.gear ?? 0}</td>
                      <td className="font-mono" style={{ color: pt.rpm > 0 ? ATTACK_COLORS.RPM : '#94a3b8', fontWeight: pt.rpm > 0 ? 'bold' : 'normal' }}>{pt.rpm ?? 0}</td>
                      <td>
                        <span className={`badge-threat ${isAttack ? 'critical' : 'low'}`}>
                          {isAttack ? '공격 감지' : 'NORMAL'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* 클라이언트 사이드 페이지네이션 컨트롤 */}
          {totalPages > 1 && (
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '0.75rem', marginTop: '1rem', paddingBottom: '0.5rem' }}>
              <button
                disabled={currentPage === 0}
                onClick={() => setCurrentPage(prev => Math.max(0, prev - 1))}
                style={{ 
                  padding: '0.35rem 0.9rem', 
                  borderRadius: '0.4rem', 
                  border: '1px solid var(--border-slate)', 
                  background: currentPage === 0 ? 'var(--bg-main)' : 'var(--bg-card)', 
                  color: currentPage === 0 ? 'var(--text-muted)' : 'var(--text-main)', 
                  cursor: currentPage === 0 ? 'default' : 'pointer', 
                  fontSize: '0.8rem',
                  fontWeight: 'bold'
                }}
              >
                이전
              </button>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-main)' }}>
                {currentPage + 1} / {totalPages} 페이지 (총 {timeline.length.toLocaleString()}초)
              </span>
              <button
                disabled={currentPage >= totalPages - 1}
                onClick={() => setCurrentPage(prev => Math.min(totalPages - 1, prev + 1))}
                style={{ 
                  padding: '0.35rem 0.9rem', 
                  borderRadius: '0.4rem', 
                  border: '1px solid var(--border-slate)', 
                  background: currentPage >= totalPages - 1 ? 'var(--bg-main)' : 'var(--bg-card)', 
                  color: currentPage >= totalPages - 1 ? 'var(--text-muted)' : 'var(--text-main)', 
                  cursor: currentPage >= totalPages - 1 ? 'default' : 'pointer', 
                  fontSize: '0.8rem',
                  fontWeight: 'bold'
                }}
              >
                다음
              </button>
            </div>
          )}
        </div>

        {/* 우측 사이드 패널: 전체 데이터 기준 공격 유형별 도넛 */}
        <div className="inspector-card">
          <h4>공격 유형별 분포 (전체 데이터)</h4>
          <div style={{ display: 'flex', flexDirection: 'column', height: '100%', justifyContent: 'center' }}>
            <AttackDonutChart analysisResult={analysisResult} />
            <div style={{ fontSize: '0.7rem', color: '#64748b', marginTop: '1rem', textAlign: 'center' }}>
              {analysisResult.session?.filename} · 총 {fmtCount(analysisResult.session?.total_frames || 0)} 프레임
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
