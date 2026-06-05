import React from 'react';

const ATTACK_COLORS = { Normal: '#334155', DoS: '#ef4444', Fuzzy: '#f59e0b', Gear: '#8b5cf6', RPM: '#3b82f6' };
const ATTACK_TYPES = ['DoS', 'Fuzzy', 'Gear', 'RPM'];

export default function FileValidationPage({ analysisResult }) {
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

  if (!analysisResult) {
    return (
      <div className="tab-page-container">
        <div className="page-header">
          <h2>업로드한 파일 검증</h2>
          <p>현재 업로드한 파일의 추론 품질(혼동행렬·오탐율 등)을 검증하는 패널</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '4rem', color: '#64748b', fontSize: '0.9rem', textAlign: 'center' }}>
          검증할 분석 결과가 없습니다. 통합 관제에서 CAN 트래픽 파일을 업로드해 주세요.
        </div>
      </div>
    );
  }

  const cm = analysisResult.confusion || { mode: 'none' };
  const mt = analysisResult.metrics || {};
  const session = analysisResult.session || {};
  const mode = cm.mode || 'none';
  const labels = cm.labels && cm.labels.length ? cm.labels : ['Normal', 'DoS', 'Fuzzy', 'Gear', 'RPM'];
  const matrix = cm.matrix;
  const dist = getClassDist();
  const distTotal = Object.values(dist).reduce((a, b) => a + b, 0);

  const card = { background: 'var(--bg-card)', border: '1px solid var(--border-slate)', borderRadius: '0.9rem', padding: '1.5rem' };
  const cellColor = (val, rowSum, isDiag) => {
    if (!rowSum) return 'var(--bg-main)';
    const r = val / rowSum;
    const base = isDiag ? '16,185,129' : '239,68,68';
    return `rgba(${base}, ${(0.08 + r * 0.8).toFixed(3)})`;
  };

  const metricCards = [];
  if (mt.accuracy != null) metricCards.push({ label: '정확도 (Accuracy)', value: `${(mt.accuracy * 100).toFixed(2)}%`, color: '#10b981' });
  if (mt.macro_f1 != null) metricCards.push({ label: 'Macro F1', value: `${(mt.macro_f1 * 100).toFixed(2)}%`, color: '#3b82f6' });
  if (mt.fpr != null) metricCards.push({ label: '오탐율 (FPR)', value: `${mt.fpr.toFixed(2)}%`, color: '#ef4444' });
  if (mt.fnr != null) metricCards.push({ label: '미탐율 (FNR)', value: `${mt.fnr.toFixed(2)}%`, color: '#f59e0b' });
  metricCards.push({ label: '평균 신뢰도', value: `${((session.mean_conf || 0) * 100).toFixed(1)}%`, color: '#8b5cf6' });

  const renderDistBars = (types) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
      {types.map((type) => {
        const v = dist[type] || 0;
        const pct = distTotal > 0 ? (v / distTotal * 100) : 0;
        return (
          <div key={type} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <span style={{ width: '64px', fontSize: '0.78rem', fontWeight: 'bold', color: ATTACK_COLORS[type] }}>{type}</span>
            <div style={{ flex: 1, background: 'var(--bg-main)', borderRadius: '4px', height: '14px', overflow: 'hidden' }}>
              <div style={{ width: `${pct}%`, height: '100%', background: ATTACK_COLORS[type], transition: 'width 0.3s ease' }} />
            </div>
            <span style={{ width: '110px', textAlign: 'right', fontSize: '0.75rem', color: 'var(--text-main)' }}>{pct.toFixed(2)}% ({fmtCount(v)})</span>
          </div>
        );
      })}
    </div>
  );

  const perClass2x2 = () => {
    if (!matrix) return null;
    const total = matrix.flat().reduce((a, b) => a + b, 0);
    return ATTACK_TYPES.map((type) => {
      const k = labels.indexOf(type);
      if (k < 0) return null;
      const tp = matrix[k][k];
      const fn = matrix[k].reduce((a, b) => a + b, 0) - tp;
      const fp = matrix.reduce((a, row) => a + row[k], 0) - tp;
      const tn = total - tp - fn - fp;
      const box = (v, bg, lbl) => (
        <div style={{ background: bg, borderRadius: '6px', padding: '0.6rem', textAlign: 'center' }}>
          <div style={{ fontSize: '0.6rem', color: 'var(--text-muted)' }}>{lbl}</div>
          <div style={{ fontSize: '1rem', fontWeight: 'bold', color: 'var(--text-main)' }}>{fmtCount(v)}</div>
        </div>
      );
      return (
        <div key={type} style={{ ...card, padding: '1rem' }}>
          <h5 style={{ margin: '0 0 0.6rem', fontSize: '0.85rem', color: ATTACK_COLORS[type] }}>{type} vs 그 외</h5>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.4rem' }}>
            {box(tp, 'rgba(16,185,129,0.18)', 'TP (정탐)')}
            {box(fn, 'rgba(239,68,68,0.15)', 'FN (미탐)')}
            {box(fp, 'rgba(239,68,68,0.15)', 'FP (오탐)')}
            {box(tn, 'rgba(148,163,184,0.15)', 'TN')}
          </div>
        </div>
      );
    });
  };

  return (
    <div className="tab-page-container">
      <div className="page-header">
        <h2>업로드한 파일 검증</h2>
        <p>{session.filename} · 추론 품질 검증 (라벨 {mode === 'full' ? '완전(5클래스)' : mode === 'binary' ? '이진(정상/공격)' : '없음'} · 검증 프레임 {fmtCount(cm.labeled_frames || 0)})</p>
      </div>

      {mode === 'none' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          <div style={{ ...card, borderLeft: '4px solid var(--color-warning)' }}>
            <h4 style={{ margin: 0, color: 'var(--color-warning)', fontSize: '0.95rem' }}>⚠ 정답 라벨이 없어 정량 검증이 불가합니다.</h4>
            <p style={{ margin: '0.5rem 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              업로드 파일에 label(0~4) / attack / Flag(R·T) 컬럼이 없어 혼동행렬·오탐율을 계산할 수 없습니다.
              아래는 모델의 예측 클래스 분포입니다.
            </p>
          </div>
          <div style={card}>
            <h4 style={{ margin: '0 0 1rem', fontSize: '0.95rem', color: 'var(--text-main)' }}>예측 클래스 분포</h4>
            {renderDistBars(['DoS', 'Fuzzy', 'Gear', 'RPM'])}
          </div>
        </div>
      )}

      {mode !== 'none' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          {/* 지표 카드 행 */}
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${metricCards.length}, 1fr)`, gap: '1rem' }}>
            {metricCards.map((m) => (
              <div key={m.label} style={{ ...card, padding: '1.1rem', borderTop: `3px solid ${m.color}` }}>
                <div style={{ fontSize: '0.7rem', color: '#64748b' }}>{m.label}</div>
                <div style={{ fontSize: '1.5rem', fontWeight: 'bold', color: m.color, marginTop: '0.3rem' }}>{m.value}</div>
              </div>
            ))}
          </div>

          {/* 5x5 혼동행렬 (full) */}
          {mode === 'full' && matrix && (
            <div style={card}>
              <h4 style={{ margin: '0 0 1rem', fontSize: '0.95rem', color: 'var(--text-main)' }}>혼동행렬 (5×5) — 행: 실제, 덤: 예측</h4>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ borderCollapse: 'collapse', fontSize: '0.8rem', minWidth: '480px' }}>
                  <thead>
                    <tr>
                      <th style={{ padding: '6px 10px', color: 'var(--text-muted)' }}>실제＼예측</th>
                      {labels.map((l) => (
                        <th key={l} style={{ padding: '6px 10px', color: ATTACK_COLORS[l] || 'var(--text-main)', fontWeight: 'bold' }}>{l}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {matrix.map((row, i) => {
                      const rowSum = row.reduce((a, b) => a + b, 0);
                      return (
                        <tr key={i}>
                          <td style={{ padding: '6px 10px', fontWeight: 'bold', color: ATTACK_COLORS[labels[i]] || 'var(--text-main)' }}>{labels[i]}</td>
                          {row.map((val, j) => (
                            <td key={j} style={{ padding: '6px 10px', textAlign: 'center', background: cellColor(val, rowSum, i === j), border: '1px solid var(--border-slate)', fontWeight: i === j ? 'bold' : 'normal', color: 'var(--text-main)' }}>
                              {fmtCount(val)}
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p style={{ fontSize: '0.68rem', color: '#94a3b8', marginTop: '0.6rem' }}>대각선(녹색)=정분류, 비대각(붉은색)=오분류. 셀 색 농도는 행 기준 비율.</p>
            </div>
          )}

          {/* 공격 유형별 2x2 (full) */}
          {mode === 'full' && matrix && (
            <div>
              <h4 style={{ margin: '0 0 0.8rem', fontSize: '0.95rem', color: '#1e293b' }}>공격 유형별 2×2 혼동행렬</h4>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '1rem' }}>
                {perClass2x2()}
              </div>
            </div>
          )}

          {/* 이진 2x2 (binary) */}
          {mode === 'binary' && cm.binary && (
            <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr', gap: '1.5rem' }}>
              <div style={card}>
                <h4 style={{ margin: '0 0 1.5rem', fontSize: '0.95rem', color: 'var(--text-main)', fontWeight: 'bold' }}>
                  보안 학습 통계 2x2 혼동 행렬 (Confusion Matrix)
                </h4>
                
                {/* 2x2 혼동 행렬 시각화 컨테이너 */}
                <div style={{ display: 'flex', flexDirection: 'column', width: '100%' }}>
                  
                  {/* 모델 예측 레이블 */}
                  <div style={{ 
                    textAlign: 'center', 
                    color: '#94a3b8', 
                    fontSize: '0.75rem', 
                    fontWeight: 'bold', 
                    letterSpacing: '0.05em',
                    marginBottom: '0.75rem',
                    paddingLeft: '40px' // ACTUAL 열의 너비만큼 들여쓰기하여 그리드 중앙 정렬
                  }}>
                    모델 예측 레이블
                  </div>
                  
                  {/* 중간 영역: 실제 레이블 + 2x2 그리드 */}
                  <div style={{ display: 'flex', width: '100%', alignItems: 'stretch' }}>
                    
                    {/* 실제 레이블 (세로 회전) */}
                    <div style={{ 
                      display: 'flex', 
                      alignItems: 'center', 
                      justifyContent: 'center', 
                      width: '40px', 
                      color: '#94a3b8', 
                      fontWeight: 'bold', 
                      fontSize: '0.75rem',
                      letterSpacing: '0.05em',
                      flexShrink: 0
                    }}>
                      <div style={{ transform: 'rotate(-90deg)', whiteSpace: 'nowrap' }}>
                        실제 레이블
                      </div>
                    </div>
                    
                    {/* 2x2 그리드 */}
                    <div style={{ 
                      display: 'grid', 
                      gridTemplateColumns: '1fr 1fr', 
                      gap: '0.75rem', 
                      flex: 1 
                    }}>
                      
                      {/* True Normal (정상 판정) */}
                      <div style={{ 
                        background: '#090d16', 
                        border: '1px solid #10b981', 
                        borderRadius: '8px', 
                        padding: '1.5rem 1rem', 
                        display: 'flex', 
                        flexDirection: 'column', 
                        justifyContent: 'center', 
                        alignItems: 'center', 
                        gap: '0.5rem' 
                      }}>
                        <div style={{ fontSize: '0.75rem', color: '#64748b' }}>True Normal (정상 판정)</div>
                        <div style={{ fontSize: '2.2rem', fontWeight: 'bold', color: '#10b981', fontFamily: 'monospace' }}>
                          {fmtCount(cm.binary.tn)}
                        </div>
                      </div>
                      
                      {/* False Attack (오탐) */}
                      <div style={{ 
                        background: '#090d16', 
                        border: '1px solid #334155', 
                        borderRadius: '8px', 
                        padding: '1.5rem 1rem', 
                        display: 'flex', 
                        flexDirection: 'column', 
                        justifyContent: 'center', 
                        alignItems: 'center', 
                        gap: '0.5rem' 
                      }}>
                        <div style={{ fontSize: '0.75rem', color: '#64748b' }}>False Attack (오탐)</div>
                        <div style={{ fontSize: '2.2rem', fontWeight: 'bold', color: '#f1f5f9', fontFamily: 'monospace' }}>
                          {fmtCount(cm.binary.fp)}
                        </div>
                      </div>
                      
                      {/* False Normal (미탐) */}
                      <div style={{ 
                        background: '#090d16', 
                        border: '1px solid #334155', 
                        borderRadius: '8px', 
                        padding: '1.5rem 1rem', 
                        display: 'flex', 
                        flexDirection: 'column', 
                        justifyContent: 'center', 
                        alignItems: 'center', 
                        gap: '0.5rem' 
                      }}>
                        <div style={{ fontSize: '0.75rem', color: '#64748b' }}>False Normal (미탐)</div>
                        <div style={{ fontSize: '2.2rem', fontWeight: 'bold', color: '#f1f5f9', fontFamily: 'monospace' }}>
                          {fmtCount(cm.binary.fn)}
                        </div>
                      </div>
                      
                      {/* True Attack (참 탐지) */}
                      <div style={{ 
                        background: '#090d16', 
                        border: '1px solid #ef4444', 
                        borderRadius: '8px', 
                        padding: '1.5rem 1rem', 
                        display: 'flex', 
                        flexDirection: 'column', 
                        justifyContent: 'center', 
                        alignItems: 'center', 
                        gap: '0.5rem' 
                      }}>
                        <div style={{ fontSize: '0.75rem', color: '#64748b' }}>True Attack (참 탐지)</div>
                        <div style={{ fontSize: '2.2rem', fontWeight: 'bold', color: '#ef4444', fontFamily: 'monospace' }}>
                          {fmtCount(cm.binary.tp)}
                        </div>
                      </div>
                      
                    </div>
                  </div>
                  
                  {/* 하단 범례 */}
                  <div style={{ 
                    display: 'flex', 
                    justifyContent: 'space-between', 
                    marginTop: '1rem', 
                    paddingLeft: '40px', // ACTUAL 열의 너비만큼 들여쓰기
                    color: '#64748b',
                    fontSize: '0.75rem'
                  }}>
                    <div style={{ flex: 1, textAlign: 'center' }}>좌: 정상 | 우: 공격</div>
                    <div style={{ flex: 1, textAlign: 'center' }}>상: 정상 | 하: 공격</div>
                  </div>
                  
                </div>
              </div>
              <div style={card}>
                <h4 style={{ margin: '0 0 1rem', fontSize: '0.95rem', color: 'var(--text-main)' }}>공격 프레임의 유형별 예측 분포</h4>
                <p style={{ fontSize: '0.7rem', color: 'var(--text-muted)', margin: '0 0 0.8rem' }}>* 이진 라벨이라 실제 공격 유형은 알 수 없어 모델 예측 분포만 표시합니다.</p>
                {renderDistBars(['DoS', 'Fuzzy', 'Gear', 'RPM'])}
              </div>
            </div>
          )}

          {/* per-class precision/recall/f1 (full) */}
          {mode === 'full' && mt.per_class && mt.per_class.length > 0 && (
            <div style={card}>
              <h4 style={{ margin: '0 0 1rem', fontSize: '0.95rem', color: 'var(--text-main)' }}>클래스별 정밀도 / 재현율 / F1</h4>
              <table style={{ borderCollapse: 'collapse', fontSize: '0.8rem', width: '100%' }}>
                <thead>
                  <tr style={{ borderBottom: '2px solid var(--border-slate)', color: 'var(--text-muted)' }}>
                    <th style={{ padding: '6px 10px', textAlign: 'left' }}>클래스</th>
                    <th style={{ padding: '6px 10px' }}>Precision</th>
                    <th style={{ padding: '6px 10px' }}>Recall</th>
                    <th style={{ padding: '6px 10px' }}>F1</th>
                    <th style={{ padding: '6px 10px' }}>Support</th>
                    <th style={{ padding: '6px 10px', width: '30%' }}>F1</th>
                  </tr>
                </thead>
                <tbody>
                  {mt.per_class.map((p) => (
                    <tr key={p.label} style={{ borderBottom: '1px solid var(--border-slate)' }}>
                      <td style={{ padding: '6px 10px', fontWeight: 'bold', color: ATTACK_COLORS[p.label] || 'var(--text-main)' }}>{p.label}</td>
                      <td style={{ padding: '6px 10px', textAlign: 'center' }}>{(p.precision * 100).toFixed(1)}%</td>
                      <td style={{ padding: '6px 10px', textAlign: 'center' }}>{(p.recall * 100).toFixed(1)}%</td>
                      <td style={{ padding: '6px 10px', textAlign: 'center', fontWeight: 'bold' }}>{(p.f1 * 100).toFixed(1)}%</td>
                      <td style={{ padding: '6px 10px', textAlign: 'center', color: 'var(--text-muted)' }}>{fmtCount(p.support)}</td>
                      <td style={{ padding: '6px 10px' }}>
                        <div style={{ background: 'var(--bg-main)', borderRadius: '4px', height: '12px', overflow: 'hidden' }}>
                          <div style={{ width: `${p.f1 * 100}%`, height: '100%', background: ATTACK_COLORS[p.label] || '#3b82f6' }} />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
