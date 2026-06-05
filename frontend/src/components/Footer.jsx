import React from 'react';

export default function Footer() {
  return (
    <footer style={{
      textAlign: 'center',
      padding: '1rem',
      fontSize: '0.7rem',
      color: 'var(--text-muted)',
      letterSpacing: '0.05em',
      fontFamily: 'monospace',
      borderTop: '1px solid var(--border-slate)',
      backgroundColor: 'var(--bg-main)',
      width: '100%'
    }}>
      RT-ADS SECURE TERMINAL V4.2.0 • RESTRICTED ACCESS
    </footer>
  );
}
