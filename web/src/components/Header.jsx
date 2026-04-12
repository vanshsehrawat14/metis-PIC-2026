import { useState, useEffect } from 'react';
import { useMetisAPI } from '../hooks/useMetisAPI';

export default function Header() {
  const [health, setHealth] = useState(null);
  const api = useMetisAPI();

  useEffect(() => {
    api.getHealth()
      .then(setHealth)
      .catch(() => setHealth(null));
  }, []);

  const isOnline = health?.status === 'operational';
  const venueCount = health?.venues_loaded || 0;

  return (
    <header style={{
      height: 64,
      padding: '0 24px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      borderBottom: '1px solid var(--border-subtle)',
      background: 'var(--bg-secondary)',
      flexShrink: 0,
    }}>
      <div>
        <div style={{
          fontFamily: "'Instrument Serif', serif",
          fontSize: 18,
          color: 'var(--text-primary)',
          letterSpacing: '0.08em',
          lineHeight: 1.2,
        }}>
          METIS INDUSTRIES
        </div>
        <div className="label" style={{ marginTop: 2 }}>
          Decision Intelligence Engine
        </div>
      </div>

      <div style={{ textAlign: 'right' }}>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'flex-end',
          gap: 6,
          fontSize: 10,
          fontWeight: 500,
          letterSpacing: '0.12em',
          textTransform: 'uppercase',
        }}>
          <span
            className="status-dot"
            style={{
              background: isOnline ? 'var(--status-safe)' : 'var(--status-danger)',
            }}
          />
          <span style={{ color: isOnline ? 'var(--text-secondary)' : 'var(--status-danger)' }}>
            {isOnline ? 'System Operational' : 'Offline'}
          </span>
        </div>
        <div style={{
          fontSize: 10,
          color: 'var(--text-tertiary)',
          letterSpacing: '0.04em',
          marginTop: 2,
        }}>
          {isOnline ? `Las Vegas \u00B7 ${venueCount} venues` : 'Backend not connected'}
        </div>
      </div>
    </header>
  );
}
