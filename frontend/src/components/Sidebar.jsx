import React from 'react';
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

export default function Sidebar({ currentMenu, setCurrentMenu, loggedInUser, handleLogout, onHistoryClick }) {
  const menuItems = [
    { key: 'HOME', label: '통합 관제', icon: <Home size={18} /> },
    { key: 'CAN_TRAFFIC', label: 'CAN 트래픽 모니터링', icon: <Network size={18} /> },
    { key: 'RESPONSE_STATUS', label: '상세분석', icon: <CheckCircle size={18} /> },
    { key: 'HISTORY', label: '분석 이력', icon: <Clock size={18} />, action: onHistoryClick },
    { key: 'FILE_VALIDATION', label: '업로드한 파일 검증', icon: <FileText size={18} /> },
    { key: 'DATA_VISUALIZATION', label: '데이터 시각화', icon: <Activity size={18} />, adminOnly: true },
    { key: 'SETTING', label: '시스템 설정', icon: <Settings size={18} /> }
  ];

  return (
    <aside className="sidebar" style={{ minWidth: '240px', flexShrink: 0 }}>
      {/* 로고 영역 */}
      <div className="sidebar-logo-section" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', cursor: 'pointer' }} onClick={() => setCurrentMenu('HOME')}>
        <div className="logo-box">
          <Activity size={24} color="#3b82f6" />
        </div>
        <div className="logo-text">
          <h2>RT-ADS</h2>
          <p>ccOS Security</p>
        </div>
      </div>

      {/* 내비게이션 메뉴 */}
      <nav className="nav-menu">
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
            >
              {item.icon}
              <span>{item.label}</span>
            </div>
          );
        })}
      </nav>

      {/* 하단 사용자 프로필 및 로그아웃 */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginTop: 'auto' }}>
        <div className="profile-card">
          <div className="avatar-box">
            <User size={16} />
          </div>
          <div className="profile-info">
            <h4>{loggedInUser}님</h4>
            <p>{loggedInUser.toLowerCase() === 'admin' ? 'SYSTEM ADMIN' : 'OPERATOR'}</p>
          </div>
        </div>

        <button 
          onClick={handleLogout}
          className="nav-item logout-menu-item"
          style={{ 
            background: 'none', 
            border: 'none', 
            width: '100%', 
            textAlign: 'left', 
            display: 'flex', 
            alignItems: 'center', 
            gap: '0.75rem', 
            padding: '0.75rem 1rem', 
            borderRadius: '0.75rem', 
            cursor: 'pointer' 
          }}
        >
          <LogOut size={18} />
          <span>로그아웃</span>
        </button>
      </div>
    </aside>
  );
}
