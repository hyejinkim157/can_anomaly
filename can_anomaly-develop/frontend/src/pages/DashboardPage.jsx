import React from 'react';
import { Shield, Upload, Activity, Clock, Database, CircleCheckBig, OctagonAlert } from 'lucide-react';
import RealtimeLineChart from '../components/Charts/RealtimeLineChart';
import AttackDonutChart from '../components/Charts/AttackDonutChart';
import KpiCard from '../components/KpiCard';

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
  handleStop,
  analysisResult,
  totalNormalCount,
  totalAttackCount
}) {

  // 공격 유형 색상/표시 공통 정의
  const ATTACK_COLORS = { Normal: '#334155', DoS: '#ef4444', Fuzzy: '#f59e0b', Gear: '#8b5cf6', RPM: '#3b82f6' };
  const ATTACK_TYPES = ['Normal', 'DoS', 'Fuzzy', 'RPM'];

  return (
    <>
      {/* 1열: 12컬럼 그리드 기반 Flat KPI 카드 6종 가로 배치 */}
      <div className="grid-12" style={{ marginTop: '0.75rem', marginBottom: '0.75rem', gap: '0.75rem' }}>
        <div className="col-2">
          <KpiCard 
            title="위협 수준" 
            value={threatLevel === 'CRITICAL' ? 'HIGH' : threatLevel === 'WARNING' ? 'WARNING' : 'LOW'} 
            color={threatLevel === 'CRITICAL' ? '#ef4444' : threatLevel === 'WARNING' ? '#F59E0B' : '#22C55E'} 
            icon={<Shield size={22} />} 
          />
        </div>
        <div className="col-2">
          <KpiCard 
            title="공격 건수" 
            value={`${totalAttackCount} 건`} 
            color="var(--text-main)" 
            icon={<Activity size={22} />} 
          />
        </div>
        <div className="col-2">
          <KpiCard 
            title="차단 성능" 
            value={`${totalAttackCount > 0 ? (totalAttackCount - 6) : 0} 건`} 
            color="var(--text-main)" 
            icon={<Database size={22} />} 
          />
        </div>
        <div className="col-2">
          <KpiCard 
            title="종합 위험도 점수" 
            value={threatLevel === 'CRITICAL' ? '65 점' : threatLevel === 'WARNING' ? '30 점' : '0 점'} 
            color="var(--text-main)" 
            icon={<Shield size={22} />} 
          />
        </div>
        <div className="col-2">
          <KpiCard 
            title="시스템 지연시간" 
            value={simState === 'RUNNING' ? '166 µs' : '182 µs'} 
            color="var(--text-main)" 
            icon={<Clock size={22} />} 
          />
        </div>
        <div className="col-2">
          <KpiCard 
            title="시스템 상태" 
            value={simState === 'RUNNING' ? 'RUNNING' : 'STOPPED'} 
            color={simState === 'RUNNING' ? '#22C55E' : '#ef4444'} 
            icon={<CircleCheckBig size={22} />} 
          />
        </div>
      </div>

      {/* 2열: 2단 배치 차트 카드 그리드 (8 : 4 분할) */}
      <div className="grid-12" style={{ flex: '1 1 0%', minHeight: '0px', gap: '0.75rem', marginBottom: '0.75rem' }}>
        
        {/* 좌측 (8칸): CAN Traffic Analysis 모니터링 카드 */}
        <div className="col-8">
          <div className="flat-card" style={{ height: '100%' }}>
            <div className="flat-card-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>CAN Traffic Analysis</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                {simState === 'RUNNING' && (
                  <div className="flat-badge success" style={{ textTransform: 'none' }}>
                    CAN Traffic Stream Active
                  </div>
                )}
                {uploadedFileName && (
                  <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                    <button 
                      onClick={(e) => {
                        e.stopPropagation();
                        handlePlayPause();
                      }}
                      className="flat-button" 
                      style={{ 
                        height: '24px', 
                        fontSize: '0.65rem', 
                        padding: '0 0.5rem', 
                        backgroundColor: isPlaying ? 'var(--color-critical)' : 'var(--color-primary)', 
                        color: '#FFFFFF', 
                        border: '1px solid var(--border-slate)', 
                        borderRadius: '4px', 
                        cursor: 'pointer', 
                        fontWeight: 'bold',
                      }}
                    >
                      {isPlaying ? '일시 정지' : '재생'}
                    </button>
                    
                    <button 
                      onClick={(e) => {
                        e.stopPropagation();
                        handleStop();
                      }}
                      className="flat-button secondary" 
                      style={{ 
                        height: '24px', 
                        fontSize: '0.65rem', 
                        padding: '0 0.5rem', 
                        backgroundColor: 'transparent', 
                        color: 'var(--text-main)', 
                        border: '1px solid var(--border-slate)', 
                        borderRadius: '4px', 
                        cursor: 'pointer',
                      }}
                    >
                      정지
                    </button>
                  </div>
                )}
              </div>
            </div>
            
            <div style={{ width: '100%', height: '300px', marginTop: '1rem', position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              
              {/* 대기 및 비연동 상태 */}
              {!analysisResult && simState === 'IDLE' && (
                <div style={{ display: 'flex', height: '100%', alignItems: 'center', justifyContent: 'center', color: '#9CA3AF', fontSize: '0.8rem', textAlign: 'center' }}>
                  <div>
                    <Activity size={28} style={{ margin: '0 auto 0.5rem', color: '#4B5563' }} />
                    <p>모의 주행 패킷 스트리밍을 개시하거나 CSV 파일을 업로드하면 실시간 파형이 렌더링됩니다.</p>
                    <p style={{ fontSize: '0.7rem', color: '#6B7280', marginTop: '0.2rem' }}>상단 HUD의 [관제 가동] 버튼을 클릭하십시오.</p>
                  </div>
                </div>
              )}

              {/* 업로드 완료 및 분석 대기 상태 */}
              {simState === 'READY' && (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
                  <p style={{ fontSize: '1.1rem', color: 'var(--text-main)', fontWeight: 'bold' }}>
                    파일 {uploadedFileName} (용량 : {uploadedFileSize}MB)
                  </p>
                  <button 
                    onClick={(e) => {
                      e.stopPropagation();
                      handleStartAnalysis();
                    }}
                    className="flat-button"
                    style={{ marginTop: '1.5rem', padding: '0.5rem 2rem', fontSize: '0.8rem' }}
                  >
                    분석 시작
                  </button>
                </div>
              )}

              {/* 분석 진행 상태 (FastAPI 연결 시) */}
              {simState === 'ANALYZING' && (
                <div style={{ width: '80%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
                  <p style={{ fontWeight: 'bold', color: 'var(--text-main)', marginBottom: '0.5rem' }}>
                    {uploadedFileName}
                  </p>
                  <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '0.75rem' }}>
                    {analysisProgress < 100 ? `분석 중... ${analysisProgress}%` : '결과 저장 중...'}
                    {displayEta > 0 && analysisProgress < 95 && ` (약 ${displayEta}초 남음)`}
                  </p>
                  <div style={{ width: '100%', background: 'var(--border-slate)', borderRadius: '4px', height: '6px', overflow: 'hidden' }}>
                    <div style={{
                      width: `${analysisProgress}%`,
                      height: '100%',
                      background: 'var(--color-accent)',
                      transition: 'width 0.4s ease',
                      borderRadius: '4px',
                    }} />
                  </div>
                </div>
              )}

              {/* 분석 결과 오류 상태 */}
              {simState === 'FORMAT_ERROR' && (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
                  <p style={{ fontSize: '1.1rem', color: 'var(--color-critical)', fontWeight: 'bold' }}>
                    {analysisError || '파일 형식이 지원되지 않습니다.'}
                  </p>
                  <button 
                    onClick={(e) => {
                      e.stopPropagation();
                      setSimState('IDLE');
                    }}
                    className="flat-button secondary"
                    style={{ marginTop: '1.5rem', padding: '0.5rem 2rem' }}
                  >
                    뒤로
                  </button>
                </div>
              )}

              {/* 분석 완료 후 재생 대기 */}
              {bucketedTimeline.length > 0 && playbackCount === 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
                  <Activity size={28} style={{ margin: '0 auto 0.5rem', color: '#4B5563' }} />
                  <p style={{ marginBottom: '0.5rem', color: 'var(--text-main)', fontWeight: 'bold' }}>분석 완료 — 재생 준비 완료</p>
                  <p style={{ marginBottom: '1.5rem', color: 'var(--text-muted)', fontSize: '0.75rem' }}>아래 [재생 시작] 버튼을 눌러 공격 타임라인을 재생하세요</p>
                  <button 
                    onClick={(e) => {
                      e.stopPropagation();
                      handlePlayPause();
                    }}
                    className="flat-button"
                    style={{ 
                      padding: '0.5rem 2rem', 
                      fontSize: '0.8rem', 
                      backgroundColor: 'var(--color-primary)', 
                      color: '#FFFFFF', 
                      border: '1px solid var(--border-slate)', 
                      borderRadius: '4px', 
                      cursor: 'pointer', 
                      fontWeight: 'bold' 
                    }}
                  >
                    재생 시작
                  </button>
                </div>
              )}

              {/* 실제 분석 결과 라인 차트 컴포넌트 렌더링 */}
              {bucketedTimeline.length > 0 && playbackCount > 0 && (
                <RealtimeLineChart 
                  bucketedTimeline={bucketedTimeline} 
                  playbackCount={playbackCount} 
                />
              )}

            </div>

            {/* 하단 설명 */}
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.65rem', color: 'rgb(107, 114, 128)', marginTop: '0.5rem', fontFamily: 'monospace' }}>
              <span>* Timeline: CAN Message Timeline (Seconds)</span>
              <span>* Stream Engine: RT-ADS ccOS Streamer</span>
            </div>
          </div>
        </div>

        {/* 우측 (4칸): 위협 분석 (Threat Analysis) 도넛 차트 카드 */}
        <div className="col-4">
          <div className="flat-card" style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
            <div className="flat-card-title">
              <span>위협 분석 (Threat Analysis)</span>
              <OctagonAlert size={16} style={{ color: 'var(--color-warning)' }} />
            </div>

            <div style={{ width: '100%', height: '300px', marginTop: '1rem', position: 'relative', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
              {analysisResult ? (
                <AttackDonutChart analysisResult={analysisResult} />
              ) : (
                <div style={{ display: 'flex', height: '100%', alignItems: 'center', justifyContent: 'center', color: '#9CA3AF', fontSize: '0.8rem', textAlign: 'center' }}>
                  <div>
                    <Shield size={28} style={{ margin: '0 auto 0.5rem', color: '#4B5563' }} />
                    <p>주행 관제를 기동하면 실시간 탐지된</p>
                    <p>위협 분석 분포 차트가 매핑됩니다.</p>
                  </div>
                </div>
              )}
            </div>

            {/* 하단 설명 */}
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.65rem', color: 'rgb(107, 114, 128)', marginTop: '0.5rem', fontFamily: 'monospace' }}>
              <span>* Threat Source: ccOS AI Core</span>
              <span>* Analysis Mode: Active Stream</span>
            </div>
          </div>
        </div>

      </div>
    </>
  );
}
