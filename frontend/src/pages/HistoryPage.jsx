import React from 'react';

export default function HistoryPage({
  sessions,
  sessionsLoading,
  loadSession,
  selectedSessions,
  toggleSelect,
  toggleSelectAll,
  deleteSelected,
  sortKey,
  sortDir,
  handleSort,
}) {
  const card = { background: 'var(--bg-card)', border: '1px solid var(--border-slate)', borderRadius: '0.9rem', padding: '1.5rem' };
  const STATUS_COLOR = { DONE: '#10b981', RUNNING: '#3b82f6', PENDING: '#f59e0b', ERROR: '#ef4444' };
  const STATUS_LABEL = { DONE: '완료', RUNNING: '분석 중', PENDING: '대기', ERROR: '오류' };

  const allSelected = sessions.length > 0 && selectedSessions.length === sessions.length;

  const sortArrow = (key) => {
    if (sortKey !== key) return <span style={{ color: '#cbd5e1', marginLeft: '4px' }}>↕</span>;
    return <span style={{ marginLeft: '4px' }}>{sortDir === 'asc' ? '↑' : '↓'}</span>;
  };

  const thBtn = (label, key, extraStyle = {}) => (
    <th
      onClick={() => handleSort(key)}
      style={{
        padding: '0.75rem 1rem',
        textAlign: 'right',
        fontWeight: 'bold',
        color: 'var(--text-muted)',
        cursor: 'pointer',
        userSelect: 'none',
        whiteSpace: 'nowrap',
        ...extraStyle,
      }}
    >
      {label}{sortArrow(key)}
    </th>
  );

  return (
    <div className="tab-page-container">
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <h2>분석 이력</h2>
          <p>최근 50건의 파일 분석 이력입니다. 행을 클릭하면 해당 결과를 불러옵니다.</p>
        </div>
        <button
          onClick={deleteSelected}
          disabled={selectedSessions.length === 0}
          style={{
            padding: '0.45rem 1rem',
            background: selectedSessions.length > 0 ? '#ef4444' : 'var(--bg-main)',
            color: selectedSessions.length > 0 ? '#fff' : 'var(--text-muted)',
            border: 'none',
            borderRadius: '0.5rem',
            fontSize: '0.82rem',
            cursor: selectedSessions.length > 0 ? 'pointer' : 'not-allowed',
            fontWeight: '600',
            transition: 'background 0.15s',
          }}
        >
          선택 삭제 {selectedSessions.length > 0 ? `(${selectedSessions.length})` : ''}
        </button>
      </div>

      <div style={card}>
        {sessionsLoading ? (
          <div style={{ textAlign: 'center', padding: '2rem', color: '#64748b', fontSize: '0.9rem' }}>불러오는 중…</div>
        ) : sessions.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '2rem', color: '#94a3b8', fontSize: '0.9rem' }}>분석 이력이 없습니다.</div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
            <thead>
              <tr style={{ background: 'var(--bg-main)', borderBottom: '2px solid var(--border-slate)' }}>
                <th style={{ padding: '0.75rem 1rem', width: '40px' }}>
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={() => toggleSelectAll(sessions)}
                    style={{ cursor: 'pointer' }}
                  />
                </th>
                <th style={{ padding: '0.75rem 1rem', textAlign: 'left', fontWeight: 'bold', color: 'var(--text-muted)', width: '50px' }}>#</th>
                <th style={{ padding: '0.75rem 1rem', textAlign: 'left', fontWeight: 'bold', color: 'var(--text-muted)' }}>파일명</th>
                <th style={{ padding: '0.75rem 1rem', textAlign: 'left', fontWeight: 'bold', color: 'var(--text-muted)', width: '90px' }}>상태</th>
                {thBtn('전체 프레임', 'total_frames', { width: '110px' })}
                {thBtn('공격 프레임', 'attack_frames', { width: '110px' })}
                {thBtn('탐지율', 'detection_rate', { width: '90px' })}
                {thBtn('분석 일시', 'created_at', { textAlign: 'left', width: '160px' })}
              </tr>
            </thead>
            <tbody>
              {sessions.map((s, i) => {
                const isSelected = selectedSessions.includes(s.id);
                return (
                  <tr
                    key={s.id}
                    style={{
                      borderBottom: '1px solid var(--border-slate)',
                      background: isSelected ? 'rgba(0, 98, 255, 0.15)' : (i % 2 === 0 ? 'var(--bg-card)' : 'rgba(255, 255, 255, 0.015)'),
                      transition: 'background 0.15s',
                    }}
                    onMouseEnter={(e) => { if (!isSelected) e.currentTarget.style.background = 'rgba(255, 255, 255, 0.04)'; }}
                    onMouseLeave={(e) => { if (!isSelected) e.currentTarget.style.background = i % 2 === 0 ? 'var(--bg-card)' : 'rgba(255, 255, 255, 0.015)'; }}
                  >
                    <td style={{ padding: '0.6rem 1rem' }} onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelect(s.id)}
                        style={{ cursor: 'pointer' }}
                      />
                    </td>
                    <td
                      style={{ padding: '0.6rem 1rem', color: '#94a3b8', fontFamily: 'monospace', cursor: s.status === 'DONE' ? 'pointer' : 'default' }}
                      onClick={() => s.status === 'DONE' && loadSession(s.id)}
                    >
                      {s.id}
                    </td>
                    <td
                      style={{ padding: '0.6rem 1rem', color: 'var(--text-main)', maxWidth: '240px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', cursor: s.status === 'DONE' ? 'pointer' : 'default' }}
                      onClick={() => s.status === 'DONE' && loadSession(s.id)}
                    >
                      {s.filename}
                    </td>
                    <td style={{ padding: '0.6rem 1rem' }}>
                      <span style={{
                        display: 'inline-block', padding: '0.2rem 0.55rem', borderRadius: '0.3rem', fontSize: '0.72rem', fontWeight: 'bold',
                        background: `${STATUS_COLOR[s.status] || '#94a3b8'}22`,
                        color: STATUS_COLOR[s.status] || '#475569',
                        border: `1px solid ${STATUS_COLOR[s.status] || '#94a3b8'}55`,
                      }}>
                        {STATUS_LABEL[s.status] || s.status}
                      </span>
                    </td>
                    <td style={{ padding: '0.6rem 1rem', textAlign: 'right', fontFamily: 'monospace', color: 'var(--text-main)' }}>
                      {(s.total_frames || 0).toLocaleString()}
                    </td>
                    <td style={{ padding: '0.6rem 1rem', textAlign: 'right', fontFamily: 'monospace', color: s.attack_frames > 0 ? '#ef4444' : '#10b981' }}>
                      {(s.attack_frames || 0).toLocaleString()}
                    </td>
                    <td style={{ padding: '0.6rem 1rem', textAlign: 'right', fontFamily: 'monospace', color: 'var(--text-main)' }}>
                      {s.detection_rate != null ? `${Number(s.detection_rate).toFixed(2)}%` : '-'}
                    </td>
                    <td style={{ padding: '0.6rem 1rem', color: 'var(--text-muted)', fontSize: '0.75rem' }}>
                      {s.created_at ? new Date(s.created_at).toLocaleString('ko-KR') : '-'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
