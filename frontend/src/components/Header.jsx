import React from 'react';
import { Shield, Clock, Upload, AlertOctagon } from 'lucide-react';

export default function Header({
  currentMenu,
  threatLevel,
  currentTime,
  simState,
  isPlaying,
  handlePlayPause,
  handleReplay,
  handleFileChange,
  fileInputRef,
  uploadedFileName,
  totalNormalCount,
  totalAttackCount
}) {
  // 상태별 뱃지 스타일 헬퍼
  const getStatusDisplay = () => {
    switch (simState) {
      case 'RUNNING':
        return (
          <span style={{ color: '#ef4444', fontWeight: 'bold', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <AlertOctagon size={13} />
            RUNNING (침입 감지)
          </span>
        );
      case 'ANALYZING':
        return <span style={{ color: '#f59e0b', fontWeight: 'bold' }}>ANALYZING (분석 중)</span>;
      case 'FINISHED':
        return <span style={{ color: '#10b981', fontWeight: 'bold' }}>FINISHED (분석 완료)</span>;
      case 'READY':
        return <span style={{ color: '#00AAD2', fontWeight: 'bold' }}>READY (준비 완료)</span>;
      default:
        return <span style={{ color: '#e5e7eb', fontWeight: 'bold' }}>IDLE (대기 중)</span>;
    }
  };

  return (
    <header className="header-hud" style={{ 
      display: 'flex', 
      justifyContent: 'space-between', 
      alignItems: 'center', 
      padding: '0 1rem', 
      borderBottom: '1px solid var(--border-slate)', 
      height: '48px', 
      backgroundColor: 'var(--bg-card)',
      color: 'var(--text-main)', 
      width: '100%',
      zIndex: 5
    }}>
      {/* 좌측: 실시간 관제 정보 상태 HUD */}
      <div style={{ display: 'flex', gap: '2rem', alignItems: 'center' }}>
        <div style={{ display: 'flex', gap: '0.5rem', fontSize: '0.75rem' }}>
          <span style={{ color: 'var(--text-muted)' }}>Current Status:</span>
          <span style={{ fontFamily: 'monospace' }}>{getStatusDisplay()}</span>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', fontSize: '0.75rem' }}>
          <span style={{ color: 'var(--text-muted)' }}>Last Update:</span>
          <span style={{ color: 'var(--text-main)', fontWeight: 'bold', fontFamily: 'monospace' }}>
            {currentTime || '대기 중'}
          </span>
        </div>
      </div>

      {/* 우측: 관제 액션 버튼 및 파일 업로드 배지 */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
        {/* 업로드 상태 및 파일 연동 표시 */}
        {uploadedFileName && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', fontSize: '0.65rem', color: 'var(--text-muted)', lineHeight: '1.2' }}>
            <span style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '0.15rem 0.4rem',
              borderRadius: '2px',
              fontWeight: '700',
              backgroundColor: 'rgba(34, 197, 94, 0.08)',
              border: '1px solid var(--color-success)',
              color: '#4ADE80'
            }}>
              파일 업로드 [연동됨]
            </span>
            <span style={{ fontSize: '0.6rem', marginTop: '2px', fontFamily: 'monospace' }}>
              CSV 로드 완료 ({(totalNormalCount + totalAttackCount).toLocaleString()}건)
            </span>
          </div>
        )}

        {/* 숨겨진 파일 인풋 */}
        <input 
          accept=".csv" 
          type="file" 
          ref={fileInputRef} 
          onChange={handleFileChange} 
          style={{ display: 'none' }} 
        />

        {/* 파일 업로드 버튼 (연동이 안되었을 때만 노출) */}
        {!uploadedFileName && (
          <button 
            type="button" 
            onClick={() => fileInputRef.current && fileInputRef.current.click()}
            className="hud-control-btn"
            style={{ 
              display: 'flex', 
              alignItems: 'center', 
              gap: '0.3rem',
              height: '28px',
              fontSize: '0.7rem',
              padding: '0 0.75rem',
              backgroundColor: '#1F2937',
              color: 'var(--text-main)',
              border: '1px solid var(--border-slate)',
              borderRadius: '4px',
              cursor: 'pointer',
              fontWeight: 'bold'
            }}
          >
            <Upload size={13} />
            <span>파일 업로드</span>
          </button>
        )}

        {/* 관제 제어 버튼 */}
        <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
          <button 
            onClick={handlePlayPause}
            disabled={!uploadedFileName}
            className="flat-button" 
            style={{ 
              height: '28px', 
              fontSize: '0.7rem', 
              padding: '0 0.75rem', 
              backgroundColor: isPlaying ? 'var(--color-critical)' : 'var(--color-primary)', 
              color: '#FFFFFF', 
              border: '1px solid var(--border-slate)', 
              borderRadius: '4px', 
              cursor: uploadedFileName ? 'pointer' : 'not-allowed', 
              fontWeight: 'bold',
              opacity: uploadedFileName ? 1 : 0.5
            }}
          >
            {isPlaying ? '일시 정지' : '관제 가동'}
          </button>
          
          <button 
            onClick={handleReplay}
            disabled={!uploadedFileName}
            className="flat-button secondary" 
            style={{ 
              height: '28px', 
              fontSize: '0.7rem', 
              padding: '0 0.75rem', 
              backgroundColor: 'transparent', 
              color: uploadedFileName ? 'var(--text-main)' : 'var(--text-muted)', 
              border: '1px solid var(--border-slate)', 
              borderRadius: '4px', 
              cursor: uploadedFileName ? 'pointer' : 'not-allowed',
              opacity: uploadedFileName ? 1 : 0.5
            }}
          >
            초기화
          </button>
        </div>
      </div>
    </header>
  );
}
