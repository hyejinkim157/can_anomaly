import React from 'react';
import { Shield, Clock } from 'lucide-react';

export default function Header({ currentMenu, threatLevel, currentTime }) {
  const menuTitles = {
    HOME: '통합 관제',
    CAN_TRAFFIC: 'CAN 트래픽 모니터링',
    RESPONSE_STATUS: '상세분석',
    HISTORY: '분석 이력',
    FILE_VALIDATION: '업로드한 파일 검증',
    DATA_VISUALIZATION: '데이터 시각화',
    SETTING: '시스템 설정'
  };

  const getThreatBadge = () => {
    switch (threatLevel) {
      case 'LOW':
        return <span className="badge-threat low">PROTECTED</span>;
      case 'WARNING':
        return <span className="badge-threat warning">WARNING</span>;
      case 'CRITICAL':
      case 'CRITICAL INTRUSION':
        return <span className="badge-threat critical">CRITICAL</span>;
      default:
        return <span className="badge-threat low">{threatLevel}</span>;
    }
  };

  return (
    <header style={{ 
      display: 'flex', 
      justifyContent: 'space-between', 
      alignItems: 'center', 
      padding: '1rem 2rem', 
      borderBottom: '1px solid var(--border-slate)', 
      height: '70px', 
      backgroundColor: '#ffffff',
      color: 'var(--text-main)', 
      width: '100%',
      zIndex: 5
    }}>
      {/* 좌측: 현재 페이지 타이틀 */}
      <div>
        <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 'bold', color: 'var(--text-main)' }}>
          {menuTitles[currentMenu] || '대시보드'}
        </h2>
      </div>

      {/* 우측: 실시간 위협 정보 간략 표시 */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem' }}>
          <Shield size={16} color={threatLevel === 'LOW' ? '#10b981' : threatLevel === 'WARNING' ? '#f97316' : '#ef4444'} />
          <span style={{ fontWeight: '500', color: 'var(--text-muted)' }}>위협 수준:</span>
          {getThreatBadge()}
        </div>
        
        {currentTime && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            <Clock size={16} />
            <span style={{ fontWeight: '500' }}>탐지 시간:</span>
            <span style={{ fontFamily: 'monospace', fontWeight: 'bold' }}>{currentTime}</span>
          </div>
        )}
      </div>
    </header>
  );
}
