import React, { useState } from 'react';
import { 
  LayoutGrid, 
  Activity, 
  AlertCircle, 
  FileText, 
  Cpu, 
  Settings, 
  User, 
  LogOut 
} from 'lucide-react';
import logoBiTransparent from '../../image/logo_bi_transparent.png';

export default function Sidebar({ currentMenu, setCurrentMenu, loggedInUser, handleLogout, onHistoryClick }) {
  const [isHovered, setIsHovered] = useState(false);

  const menuItems = [
    { key: 'HOME', label: '통합 관제', icon: <LayoutGrid size={18} /> },
    { key: 'CAN_TRAFFIC', label: 'CAN 트래펙 모니터링', icon: <Activity size={18} /> },
    { key: 'RESPONSE_STATUS', label: '상세분석', icon: <AlertCircle size={18} /> },
    { key: 'HISTORY', label: '분석 이력', icon: <FileText size={18} />, action: onHistoryClick },
    { key: 'FILE_VALIDATION', label: '데이터 시각화', icon: <Cpu size={18} />, adminOnly: true },
    { key: 'SETTING', label: '시스템 설정', icon: <Settings size={18} /> }
  ];

  // 텍스트 전환을 부드럽게 처리하여 레이아웃 흔들림(버벅임)을 없애는 최적화 트랜지션 스타일
  const textTransitionStyle = {
    opacity: isHovered ? 1 : 0,
    width: isHovered ? '120px' : '0px',
    overflow: 'hidden',
    whiteSpace: 'nowrap',
    transition: isHovered 
      ? 'opacity 0.2s ease, width 0s' 
      : 'opacity 0.1s ease, width 0s 0.1s'
  };

  return (
    <aside 
      className="sidebar" 
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={{ 
        width: isHovered ? '240px' : '72px', 
        minWidth: isHovered ? '240px' : '72px', 
        transition: 'width 0.2s cubic-bezier(0.4, 0, 0.2, 1), min-width 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
        flexShrink: 0,
        overflowX: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '1.5rem 0.5rem',
        backgroundColor: '#0B0F19'
      }}
    >
      {/* 로고 영역 (항상 노출되며, 접힐 때는 자연스럽게 잘려서 'RT' 마크만 노출되도록 크기/마진 고정) */}
      <div 
        className="sidebar-logo-section" 
        style={{ 
          display: 'flex', 
          justifyContent: 'flex-start', 
          alignItems: 'center', 
          cursor: 'pointer', 
          height: '64px', 
          overflow: 'hidden', 
          position: 'relative', 
          margin: '0.5rem 0',
          paddingLeft: '1.2rem'
        }} 
        onClick={() => setCurrentMenu('HOME')}
      >
        <img 
          src={logoBiTransparent} 
          alt="RT-ADS Logo" 
          style={{ 
            width: '120px', 
            height: 'auto', 
            objectFit: 'contain', 
            opacity: 1 // 강제 고정 노출 (사라지는 효과 제거)
          }} 
        />
      </div>

      {/* 내비게이션 메뉴 */}
      <nav className="nav-menu" style={{ flexGrow: 1, marginTop: '1.5rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
        {menuItems.map((item) => {
          if (item.adminOnly && loggedInUser.toLowerCase() !== 'admin') {
            return null;
          }
          
          const isActive = currentMenu === item.key;
          const handleClick = () => {
            if (item.action) {
              item.action();
            } else {
              setCurrentMenu(item.key);
            }
          };

          return (
            <div 
              key={item.key}
              onClick={handleClick}
              className={`nav-item ${isActive ? 'active' : ''}`}
              style={{
                display: 'flex',
                justifyContent: 'flex-start',
                alignItems: 'center',
                gap: '0.75rem',
                padding: '0.8rem 1.5rem',
                width: '100%',
                cursor: 'pointer'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minWidth: '24px' }}>
                {item.icon}
              </div>
              <span style={{ ...textTransitionStyle, fontSize: '0.8rem' }}>
                {item.label}
              </span>
            </div>
          );
        })}
      </nav>

      {/* 하단 사용자 프로필 및 로그아웃 */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginTop: 'auto', width: '100%' }}>
        <div className="profile-card" style={{ 
          display: 'flex', 
          alignItems: 'center', 
          padding: '0.5rem 1rem', 
          justifyContent: 'flex-start',
          gap: '0.75rem',
          borderRadius: '0.75rem'
        }}>
          <div className="avatar-box" style={{ flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <User size={16} />
          </div>
          <div className="profile-info" style={textTransitionStyle}>
            <h4 style={{ fontSize: '0.75rem', margin: 0 }}>{loggedInUser}님</h4>
            <p style={{ fontSize: '0.65rem', color: 'var(--text-muted)', margin: 0 }}>
              {loggedInUser.toLowerCase() === 'admin' ? 'SYSTEM ADMIN' : 'OPERATOR'}
            </p>
          </div>
        </div>

        <button 
          onClick={handleLogout}
          className="nav-item logout-menu-item"
          style={{ 
            background: 'none', 
            border: 'none', 
            width: '100%', 
            display: 'flex', 
            justifyContent: 'flex-start', 
            alignItems: 'center', 
            gap: '0.75rem', 
            padding: '0.8rem 1.5rem', 
            borderRadius: '0.75rem', 
            cursor: 'pointer'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minWidth: '24px' }}>
            <LogOut size={18} />
          </div>
          <span style={textTransitionStyle}>
            로그아웃
          </span>
        </button>
      </div>
    </aside>
  );
}
