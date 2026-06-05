import React from 'react';

export default function SettingsPage({
  dosThreshold,
  setDosThreshold,
  entropyThreshold,
  setEntropyThreshold
}) {
  return (
    <div className="tab-page-container">
      <div className="page-header">
        <h2 style={{ color: 'var(--text-main)', fontSize: '1.6rem', fontWeight: '900' }}>⚙️ ccOS 관제 행정 및 임계치 설정</h2>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginTop: '0.3rem' }}>현대차 ccOS CAN 버스 침해 사고 감지 감도 및 방화벽 차단 필터 파라미터 튜닝 패널</p>
      </div>

      <div className="settings-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem', marginTop: '1rem' }}>
        {/* 임계치 조절 슬라이더 카드 */}
        <div className="settings-card" style={{ padding: '1.75rem' }}>
          <h4 style={{ fontSize: '0.95rem', fontWeight: 'bold', color: 'var(--text-main)', borderBottom: '1px solid var(--border-slate)', paddingBottom: '0.75rem', marginBottom: '1.5rem' }}>능동 격리 임계값 세부 조절 (Threshold Tuner)</h4>
          <div className="settings-form" style={{ display: 'flex', flexDirection: 'column', gap: '1.75rem' }}>
            
            {/* DoS 슬라이더 */}
            <div className="setting-group-slider" style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
              <div className="slider-label-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8rem' }}>
                <span className="title" style={{ color: 'var(--text-main)', fontWeight: 'bold' }}>DoS 공격 감지 주파수 임계치</span>
                <span className="value font-mono" style={{ color: 'var(--color-primary)', fontWeight: 'bold', fontSize: '0.85rem' }}>{dosThreshold} Hz</span>
              </div>
              <input 
                type="range" 
                min="50" 
                max="200" 
                value={dosThreshold}
                onChange={(e) => setDosThreshold(parseInt(e.target.value))}
                style={{ width: '100%', accentColor: 'var(--color-primary)', cursor: 'pointer' }}
              />
              <p className="help-text" style={{ fontSize: '0.65rem', color: 'var(--text-muted)', lineHeight: '1.4', marginTop: '0.15rem' }}>단일 CAN ID 패킷 유입 빈도가 이 주파수보다 크면 해킹 플러딩으로 감지하여 강제 차단(Active Drop) 처리합니다.</p>
            </div>

            {/* 엔트로피 슬라이더 */}
            <div className="setting-group-slider" style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
              <div className="slider-label-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8rem' }}>
                <span className="title" style={{ color: 'var(--text-main)', fontWeight: 'bold' }}>스푸핑 데이터 엔트로피 임계치</span>
                <span className="value font-mono" style={{ color: 'var(--color-primary)', fontWeight: 'bold', fontSize: '0.85rem' }}>{entropyThreshold.toFixed(1)} Shannon</span>
              </div>
              <input 
                type="range" 
                min="1.0" 
                max="6.0" 
                step="0.1"
                value={entropyThreshold}
                onChange={(e) => setEntropyThreshold(parseFloat(e.target.value))}
                style={{ width: '100%', accentColor: 'var(--color-primary)', cursor: 'pointer' }}
              />
              <p className="help-text" style={{ fontSize: '0.65rem', color: 'var(--text-muted)', lineHeight: '1.4', marginTop: '0.15rem' }}>CAN 페이로드 바이트 무질서도가 설정값을 넘으면 데이터 위장 스푸핑 공격으로 감지하고 즉각 Drop 시킵니다.</p>
            </div>

          </div>
        </div>

        {/* 시스템 행정 설정 카드 */}
        <div className="settings-card" style={{ padding: '1.75rem' }}>
          <h4 style={{ fontSize: '0.95rem', fontWeight: 'bold', color: 'var(--text-main)', borderBottom: '1px solid var(--border-slate)', paddingBottom: '0.75rem', marginBottom: '1.5rem' }}>ccOS 커널 보안 관리 설정 (System Admin)</h4>
          <div className="admin-options-list" style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
            
            <div className="admin-option-item" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: 'var(--bg-main)', border: '1px solid var(--border-slate)', padding: '1.1rem', borderRadius: '0.75rem', boxShadow: '0 2px 4px rgba(0,0,0,0.2)' }}>
              <div className="option-text" style={{ flex: '1', paddingRight: '1rem' }}>
                <h5 style={{ fontSize: '0.8rem', fontWeight: 'bold', color: 'var(--text-main)' }}>침해 감지 비상 경고음 송출</h5>
                <p style={{ fontSize: '0.65rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>차단 성공 및 CRITICAL 공격 발생 시 관제 데스크에 보안 경고 알람 소리 전개</p>
              </div>
              <label className="toggle-switch-label" style={{ display: 'flex', alignItems: 'center', cursor: 'pointer' }}>
                <input type="checkbox" defaultChecked style={{ width: '32px', height: '18px', accentColor: 'var(--color-primary)' }} />
              </label>
            </div>

            <div className="admin-option-item" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: 'var(--bg-main)', border: '1px solid var(--border-slate)', padding: '1.1rem', borderRadius: '0.75rem', boxShadow: '0 2px 4px rgba(0,0,0,0.2)' }}>
              <div className="option-text" style={{ flex: '1', paddingRight: '1rem' }}>
                <h5 style={{ fontSize: '0.8rem', fontWeight: 'bold', color: 'var(--text-main)' }}>섀도우 버퍼 필터링 활성화</h5>
                <p style={{ fontSize: '0.65rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>위협 감지 즉시 ccOS 버퍼에서 액티브 드롭 격리 기능 연동</p>
              </div>
              <label className="toggle-switch-label" style={{ display: 'flex', alignItems: 'center', cursor: 'pointer' }}>
                <input type="checkbox" defaultChecked style={{ width: '32px', height: '18px', accentColor: 'var(--color-primary)' }} />
              </label>
            </div>

            <div className="admin-option-item" style={{ display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: '0.6rem', backgroundColor: 'var(--bg-main)', border: '1px solid var(--border-slate)', padding: '1.1rem', borderRadius: '0.75rem', boxShadow: '0 2px 4px rgba(0,0,0,0.2)' }}>
              <div className="option-text">
                <h5 style={{ fontSize: '0.8rem', fontWeight: 'bold', color: 'var(--text-main)' }}>백엔드 파이썬 서버 API 엔드포인트 URL</h5>
                <p style={{ fontSize: '0.65rem', color: 'var(--text-muted)', marginTop: '0.2rem', marginBottom: '0.25rem' }}>FastAPI 서버의 실시간 데이터 연동 Websocket 스트림 주소</p>
              </div>
              <input 
                type="text" 
                placeholder="ws://localhost:8000/api/can-stream" 
                defaultValue="ws://localhost:8000/api/can-stream"
                style={{ backgroundColor: 'var(--bg-card)', border: '1px solid var(--border-slate)', padding: '0.6rem 0.8rem', borderRadius: '0.5rem', color: 'var(--text-main)', fontSize: '0.75rem', outline: 'none', transition: 'border-color 0.2s' }}
                onFocus={(e) => e.target.style.borderColor = 'var(--color-primary)'}
                onBlur={(e) => e.target.style.borderColor = 'var(--border-slate)'}
              />
            </div>

          </div>
        </div>
      </div>
    </div>
  );
}
