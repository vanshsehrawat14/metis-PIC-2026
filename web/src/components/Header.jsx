import { useState, useEffect } from 'react';
import { useMetisAPI } from '../hooks/useMetisAPI';

function LiveClock() {
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const pad = (n) => String(n).padStart(2, '0');
  const dateStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const timeStr = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;

  // Abbreviated timezone
  let tz = '';
  try {
    tz = ' ' + now.toLocaleTimeString('en-US', { timeZoneName: 'short' }).split(' ').pop();
  } catch {
    tz = '';
  }

  return (
    <div style={{
      fontFamily: "'JetBrains Mono', monospace",
      fontSize: 11,
      color: 'var(--text-tertiary)',
      letterSpacing: '0.04em',
      marginTop: 3,
      fontWeight: 300,
      tabularNums: 'tabular-nums',
    }}>
      {dateStr} {timeStr}{tz}
    </div>
  );
}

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
        <LiveClock />
      </div>
    </header>
  );
}
