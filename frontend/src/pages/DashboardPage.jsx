import React from 'react';
import { Shield, Upload, Activity } from 'lucide-react';
import RealtimeLineChart from '../components/Charts/RealtimeLineChart';
import AttackDonutChart from '../components/Charts/AttackDonutChart';

export default function DashboardPage({
  threatLevel,
  currentTime,
  setCurrentMenu,
  simState,
  setSimState,
  uploadedFileName,
  uploadedFileSize,
  analysisProgress,
  displayEta,
  analysisError,
  fileInputRef,
  handleFileChange,
  handleStartAnalysis,
  bucketedTimeline,
  playbackCount,
  isPlaying,
  handlePlayPause,
  handleReplay,
  analysisResult,
  renderAttackDonut
}) {

  // 공격 유형 색상/표시 공통 정의
  const ATTACK_COLORS = { Normal: '#334155', DoS: '#ef4444', Fuzzy: '#f59e0b', Gear: '#8b5cf6', RPM: '#3b82f6' };
  const ATTACK_TYPES = ['DoS', 'Fuzzy', 'Gear', 'RPM'];

  return (
    <>
      {/* 1열: 최상단 요약 & 업로드 바 */}
      <div className="top-row-grid">
        
        {/* 보안 상태 지표 카드 (Protected Card) */}
        <div className="status-card">
          <div className="status-info-group">
            <div className={`status-icon-box ${
              threatLevel === 'LOW' ? 'low' :
              threatLevel === 'WARNING' ? 'warning' : 'critical'
            }`}>
              <Shield size={36} />
            </div>
            <div className="status-text">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <h3>
                  {threatLevel === 'LOW' && 'PROTECTED'}
                  {threatLevel === 'WARNING' && 'WARNING'}
                  {threatLevel === 'CRITICAL' && 'CRITICAL INTRUSION'}
                </h3>
                <button 
                  onClick={() => setCurrentMenu('RESPONSE_STATUS')}
                  style={{ 
                    padding: '2px 8px', 
                    fontSize: '12px', 
                    backgroundColor: '#f1f5f9', 
                    color: '#334155', 
                    border: '1px solid #cbd5e1', 
                    borderRadius: '4px', 
                    cursor: 'pointer', 
                    fontWeight: 'bold' 
                  }}
                >
                  자세히
                </button>
              </div>
              <p>
                {threatLevel === 'LOW' && '시스템이 안전하게 보호되고 있습니다.'}
                {threatLevel === 'WARNING' && '가짜 DoS 침해 신호가 감지되어 차단 중입니다.'}
                {threatLevel === 'CRITICAL' && '비상 침입 감지! 변속기 위장 공격을 선제 격리했습니다.'}
              </p>
            </div>
          </div>

          {/* 우측 배지 지표 */}
          <div className="status-meta">
            <div style={{ fontSize: '10px', color: '#1e293b', fontFamily: 'monospace' }}>위협 수준</div>
            <span className={`badge-threat ${
              threatLevel === 'LOW' ? 'low' :
              threatLevel === 'WARNING' ? 'warning' : 'critical'
            }`}>
              {threatLevel}
            </span>
            <div style={{ fontSize: '10px', color: '#1e293b', fontFamily: 'monospace', marginTop: '8px' }}>마지막 탐지 시간</div>
            <div style={{ fontSize: '12px', color: '#1e293b', fontWeight: 'bold', fontFamily: 'monospace' }}>{currentTime}</div>
          </div>
        </div>

        {/* 📂 첨부파일 업로드 카드 (Upload Card) */}
        <div className={`upload-card ${simState === 'IDLE' ? 'pulse' : ''}`}>
          <div className="upload-header">
            <div className="upload-title">
              <h4 style={{ color: 'var(--text-main)' }}>첨부파일 업로드 [최대 10MB]</h4>
            </div>
          </div>

          {/* 중앙 드롭존 & 기동 컨트롤 */}
          <div className="dropzone-container">
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              accept=".csv,.xlsx,.xls,.parquet,.zip"
              style={{ display: 'none' }}
            />

            {simState === 'IDLE' && (
              <div className="dropzone" onClick={() => fileInputRef.current.click()}>
                <p style={{ fontWeight: 'bold', fontSize: '0.8rem', color: '#0f172a', margin: '0.25rem 0' }}>
                  Drag & Drop or Click to Upload
                </p>
                <p style={{ fontSize: '0.65rem', color: '#475569', marginBottom: '0.25rem' }}>MAX FILE SIZE: 1GB</p>
                <p style={{ fontSize: '0.6rem', color: '#64748b', marginBottom: '1rem' }}>CSV · XLSX · Parquet · ZIP</p>
                <button
                  type="button"
                  className="btn-upload-action"
                  style={{ pointerEvents: 'none' }} // 드롭존 클릭 이벤트와 겹치지 않게 조절
                >
                  <span>UPLOAD FILE</span>
                </button>
              </div>
            )}

            {simState === 'ANALYZING' && (
              <div className="completed-container">
                <p style={{ fontWeight: 'bold', color: '#0f172a', marginBottom: '0.5rem' }}>
                  {uploadedFileName}
                </p>
                <p style={{ fontSize: '0.7rem', color: '#475569', marginBottom: '0.75rem' }}>
                  {analysisProgress < 100 ? `분석 중... ${analysisProgress}%` : '결과 저장 중...'}
                  {displayEta > 0 && analysisProgress < 95 && ` (약 ${displayEta}초 남음)`}
                </p>
                <div style={{ width: '100%', background: '#e2e8f0', borderRadius: '4px', height: '6px', overflow: 'hidden' }}>
                  <div style={{
                    width: `${analysisProgress}%`,
                    height: '100%',
                    background: 'linear-gradient(90deg, #3b82f6, #06b6d4)',
                    transition: 'width 0.4s ease',
                    borderRadius: '4px',
                  }} />
                </div>
              </div>
            )}

            {simState === 'FORMAT_ERROR' && (
              <div className="completed-container">
                <p style={{ fontWeight: 'bold', color: '#ef4444', marginBottom: '0.5rem' }}>분석 실패</p>
                <p style={{ fontSize: '0.65rem', color: '#64748b', marginBottom: '0.75rem' }}>
                  {analysisError || '파일 형식이 지원되지 않습니다.'}
                </p>
                <button onClick={() => { setSimState('IDLE'); setTimeout(() => fileInputRef.current.click(), 100); }} className="btn-replay">
                  <Upload size={10} style={{ marginRight: '4px' }} />
                  <span>다시 시도</span>
                </button>
              </div>
            )}

            {(simState === 'READY' || simState === 'FINISHED') && (
              <div className="completed-container">
                <p style={{ fontWeight: 'bold', color: '#0f172a' }}>
                  {uploadedFileName}이(가) <br /> 정상적으로 업로드되었습니다.
                </p>
                <button
                  onClick={() => { setSimState('IDLE'); setTimeout(() => fileInputRef.current.click(), 100); }}
                  className="btn-replay"
                >
                  <Upload size={10} style={{ marginRight: '4px' }} />
                  <span>업로드</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 2열: 실시간 차트 & 공격 유형 도넛 차트 */}
      <div className="charts-grid">
        
        {/* 실시간 CAN 트래픽 모니터링 카드 (Line Chart) */}
        <div className="chart-card">
          <div className="chart-header-row">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h4 style={{ color: 'var(--text-main)' }}>실시간 CAN 트래픽 모니터링</h4>
              <button
                onClick={() => setCurrentMenu('CAN_TRAFFIC')}
                style={{ 
                  padding: '2px 8px', 
                  fontSize: '12px', 
                  backgroundColor: '#f1f5f9', 
                  color: '#334155', 
                  border: '1px solid #cbd5e1', 
                  borderRadius: '4px', 
                  cursor: 'pointer', 
                  fontWeight: 'bold' 
                }}
              >
                자세히
              </button>
              
              {/* 재생 컨트롤 — 분석 완료 후에만 표시 */}
              {bucketedTimeline.length > 0 && (
                <div style={{ display: 'flex', gap: '4px', marginLeft: '4px' }}>
                  <button
                    onClick={handlePlayPause}
                    title={isPlaying ? '일시정지' : (playbackCount >= bucketedTimeline.length ? '다시 재생' : '재생')}
                    style={{ 
                      padding: '2px 8px', 
                      fontSize: '12px', 
                      backgroundColor: isPlaying ? '#f59e0b' : '#3b82f6', 
                      color: '#fff', 
                      border: 'none', 
                      borderRadius: '4px', 
                      cursor: 'pointer', 
                      fontWeight: 'bold' 
                    }}
                  >
                    {isPlaying ? '⏸' : (playbackCount >= bucketedTimeline.length ? '↺' : '▶')}
                  </button>
                  {playbackCount > 0 && (
                    <button
                      onClick={handleReplay}
                      title="처음부터"
                      style={{ 
                        padding: '2px 8px', 
                        fontSize: '12px', 
                        backgroundColor: '#475569', 
                        color: '#fff', 
                        border: 'none', 
                        borderRadius: '4px', 
                        cursor: 'pointer' 
                      }}
                    >
                      ↺
                    </button>
                  )}
                  <span style={{ fontSize: '11px', color: '#94a3b8', alignSelf: 'center' }}>
                    {playbackCount}/{bucketedTimeline.length}
                  </span>
                </div>
              )}
            </div>

            {/* 공격 유형별 색상 범례 */}
            <div style={{ display: 'flex', gap: '0.85rem', flexWrap: 'wrap' }}>
              {ATTACK_TYPES.map((type) => (
                <span key={type} style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.7rem', color: '#475569', fontWeight: 'bold' }}>
                  <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: ATTACK_COLORS[type] }}></span>
                  {type}
                </span>
              ))}
            </div>
          </div>

          {/* 실시간 차트 그리는 영역 */}
          <div className="chart-display-area">
            
            {/* 초기 대기 상태 */}
            {!analysisResult && simState === 'IDLE' && (
              <div className="empty-state-message">
                <div className="empty-icon-circle">
                  <Activity size={20} />
                </div>
                <p className="primary">분석할 CAN 트래픽 파일을 업로드해 주세요.</p>
                <p className="secondary">데이터가 주입되면 실시간 파형 모니터가 기동합니다.</p>
              </div>
            )}

            {/* 업로드 완료 및 분석 대기 상태 */}
            {simState === 'READY' && (
              <div className="empty-state-message" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                <p className="primary" style={{ fontSize: '1.2rem', color: '#1e293b', fontWeight: 'bold' }}>
                  파일 {uploadedFileName} (용량 : {uploadedFileSize}MB)
                </p>
                <button 
                  onClick={(e) => {
                    e.stopPropagation();
                    handleStartAnalysis();
                  }}
                  style={{ 
                    marginTop: '1.5rem', 
                    padding: '0.75rem 2rem', 
                    backgroundColor: '#002c5f', 
                    color: '#fff', 
                    border: 'none', 
                    borderRadius: '0.5rem', 
                    fontWeight: 'bold', 
                    cursor: 'pointer' 
                  }}
                >
                  분석 시작
                </button>
              </div>
            )}

            {/* 규격 오류 상태 */}
            {simState === 'FORMAT_ERROR' && (
              <div className="empty-state-message" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                <p className="primary" style={{ fontSize: '1.2rem', color: '#ff0055', fontWeight: 'bold' }}>
                  형식이 이상합니다
                </p>
                <button 
                  onClick={(e) => {
                    e.stopPropagation();
                    setSimState('READY');
                  }}
                  style={{ 
                    marginTop: '1.5rem', 
                    padding: '0.75rem 2rem', 
                    backgroundColor: '#1e293b', 
                    color: '#fff', 
                    border: 'none', 
                    borderRadius: '0.5rem', 
                    fontWeight: 'bold', 
                    cursor: 'pointer' 
                  }}
                >
                  뒤로
                </button>
              </div>
            )}

            {/* 분석 완료 후 재생 대기 안내 */}
            {bucketedTimeline.length > 0 && playbackCount === 0 && (
              <div className="empty-state-message" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                <div className="empty-icon-circle"><Activity size={20} /></div>
                <p className="primary" style={{ marginBottom: '0.5rem' }}>분석 완료 — 재생 준비 완료</p>
                <p className="secondary" style={{ marginBottom: '1rem' }}>▶ 버튼을 눌러 공격 타임라인을 재생하세요</p>
                <button
                  onClick={handlePlayPause}
                  style={{ 
                    padding: '0.5rem 1.5rem', 
                    backgroundColor: '#3b82f6', 
                    color: '#fff', 
                    border: 'none', 
                    borderRadius: '6px', 
                    fontWeight: 'bold', 
                    cursor: 'pointer', 
                    fontSize: '0.9rem' 
                  }}
                >
                  ▶ 재생 시작
                </button>
              </div>
            )}

            {/* 실제 분석 결과가 존재할 시 실시간 라인 차트 컴포넌트 렌더링 */}
            {bucketedTimeline.length > 0 && playbackCount > 0 && (
              <RealtimeLineChart 
                bucketedTimeline={bucketedTimeline} 
                playbackCount={playbackCount} 
              />
            )}
          </div>

          {/* 하단 범례 */}
          <div className="chart-legends">
            <span>X축: 경과 시간(초){bucketedTimeline.length > 0 && Math.ceil(bucketedTimeline[bucketedTimeline.length-1].timestamp_sec ?? bucketedTimeline.length) > 60 ? ' (구간별 집계)' : ''}</span>
            <div className="legend-group">
              {ATTACK_TYPES.map((type) => (
                <span key={type} className="legend-item">
                  <span className="legend-bullet" style={{ backgroundColor: ATTACK_COLORS[type] }}></span> {type}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* 2) 탐지된 공격 유형 분포 (도넛 차트 카드) */}
        <div className="dashboard-card" style={{ flex: 1, minWidth: '300px', padding: '1.5rem', background: '#1e293b', borderRadius: '12px', display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 'bold', color: '#f8fafc' }}>탐지된 공격 유형 분포</h3>
            <span style={{ fontSize: '0.75rem', background: 'rgba(255,255,255,0.05)', padding: '2px 8px', borderRadius: '4px', color: '#94a3b8' }}>전체 데이터</span>
          </div>

          {analysisResult ? (
            <AttackDonutChart analysisResult={analysisResult} />
          ) : (
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b', fontSize: '0.8rem', textAlign: 'center', padding: '2rem' }}>
              파일을 업로드하면 공격 유형별 분포가 표시됩니다.
            </div>
          )}
        </div>
      </div>
    </>
  );
}
