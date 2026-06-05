import React, { useState } from 'react';
import { 
  Home, 
  Network, 
  CheckCircle, 
  Clock, 
  FileText, 
  Activity, 
  Settings, 
  User, 
  LogOut 
} from 'lucide-react';
import logoBiBlack from '../../image/logo_bi_black.png';

export default function Sidebar({ currentMenu, setCurrentMenu, loggedInUser, handleLogout, onHistoryClick }) {
  const [isHovered, setIsHovered] = useState(false);

  const menuItems = [
    { key: 'HOME', label: '통합 관제', icon: <Home size={18} /> },
    { key: 'CAN_TRAFFIC', label: 'CAN 트래펙 모니터링', icon: <Network size={18} /> },
    { key: 'RESPONSE_STATUS', label: '상세분석', icon: <CheckCircle size={18} /> },
    { key: 'HISTORY', label: '분석 이력', icon: <Clock size={18} />, action: onHistoryClick },
    { key: 'FILE_VALIDATION', label: '데이터 시각화', icon: <Activity size={18} />, adminOnly: true },
    { key: 'SETTING', label: '시스템 설정', icon: <Settings size={18} /> }
  ];

  return (
    <aside 
      className="sidebar" 
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={{ 
        width: isHovered ? '240px' : '72px', 
        minWidth: isHovered ? '240px' : '72px', 
        transition: 'width 0.3s cubic-bezier(0.4, 0, 0.2, 1), min-width 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
        flexShrink: 0,
        overflowX: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '1.5rem 0.5rem',
        backgroundColor: '#060A13'
      }}
    >
      {/* 로고 영역 */}
      <div 
        className="sidebar-logo-section" 
        style={{ 
          display: 'flex', 
          justifyContent: 'center', 
          alignItems: 'center', 
          cursor: 'pointer', 
          height: isHovered ? '64px' : '0px', 
          opacity: isHovered ? 1 : 0,
          overflow: 'hidden', 
          position: 'relative', 
          margin: isHovered ? '0.5rem 0' : '0',
          transition: 'height 0.3s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.3s, margin 0.3s'
        }} 
        onClick={() => setCurrentMenu('HOME')}
      >
        <img 
          src={logoBiBlack} 
          alt="RT-ADS Logo" 
          style={{ 
            width: '240px', 
            height: 'auto', 
            objectFit: 'contain', 
            mixBlendMode: 'screen',
            marginTop: '-5px', 
            marginBottom: '-5px' 
          }} 
        />
      </div>

      {/* 내비게이션 메뉴 */}
      <nav className="nav-menu" style={{ flexGrow: 1, marginTop: '1.5rem' }}>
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
                justifyContent: isHovered ? 'flex-start' : 'center',
                alignItems: 'center',
                gap: isHovered ? '0.75rem' : '0',
                padding: isHovered ? '0.8rem 1rem' : '0.8rem 0',
                width: '100%',
                transition: 'padding 0.3s, justify-content 0.3s, gap 0.3s',
                cursor: 'pointer'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minWidth: '24px' }}>
                {item.icon}
              </div>
              <span style={{ 
                opacity: isHovered ? 1 : 0, 
                width: isHovered ? 'auto' : '0px',
                overflow: 'hidden',
                whiteSpace: 'nowrap',
                transition: 'opacity 0.2s, width 0.2s',
                fontSize: '0.8rem'
              }}>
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
          padding: isHovered ? '0.5rem' : '0.5rem 0', 
          justifyContent: isHovered ? 'flex-start' : 'center',
          gap: isHovered ? '0.75rem' : '0',
          borderRadius: '0.75rem',
          transition: 'padding 0.3s, justify-content 0.3s'
        }}>
          <div className="avatar-box" style={{ flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <User size={16} />
          </div>
          <div className="profile-info" style={{ 
            opacity: isHovered ? 1 : 0, 
            width: isHovered ? 'auto' : '0px', 
            overflow: 'hidden', 
            whiteSpace: 'nowrap',
            transition: 'opacity 0.2s, width 0.2s' 
          }}>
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
            justifyContent: isHovered ? 'flex-start' : 'center', 
            alignItems: 'center', 
            gap: isHovered ? '0.75rem' : '0', 
            padding: isHovered ? '0.75rem 1rem' : '0.75rem 0', 
            borderRadius: '0.75rem', 
            cursor: 'pointer',
            transition: 'padding 0.3s, justify-content 0.3s'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minWidth: '24px' }}>
            <LogOut size={18} />
          </div>
          <span style={{ 
            opacity: isHovered ? 1 : 0, 
            width: isHovered ? 'auto' : '0px',
            overflow: 'hidden',
            whiteSpace: 'nowrap',
            transition: 'opacity 0.2s, width 0.2s' 
          }}>
            로그아웃
          </span>
        </button>
      </div>
    </aside>
  );
}
