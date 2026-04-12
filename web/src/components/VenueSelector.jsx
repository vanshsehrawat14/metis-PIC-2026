import { useState, useEffect, useRef } from 'react';
import { useMetisAPI } from '../hooks/useMetisAPI';

const TYPE_ORDER = ['stadium', 'arena', 'theater', 'convention', 'other'];

function groupVenues(venues) {
  const groups = {};
  for (const v of venues) {
    const types = v.event_types || [];
    let group = 'other';
    if (v.capacity >= 30000) group = 'stadium';
    else if (types.some(t => ['boxing_mma', 'concert', 'sports'].includes(t))) group = 'arena';
    else if (types.includes('theater')) group = 'theater';
    else if (types.includes('convention')) group = 'convention';

    if (!groups[group]) groups[group] = [];
    groups[group].push(v);
  }
  return groups;
}

export default function VenueSelector({ open, onClose, onSelect }) {
  const [venues, setVenues] = useState([]);
  const [filter, setFilter] = useState('');
  const api = useMetisAPI();
  const ref = useRef(null);

  useEffect(() => {
    if (open && venues.length === 0) {
      api.getVenues()
        .then(data => setVenues(data.venues || []))
        .catch(() => {});
    }
  }, [open]);

  useEffect(() => {
    function handleClick(e) {
      if (ref.current && !ref.current.contains(e.target)) onClose();
    }
    if (open) document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [open, onClose]);

  if (!open) return null;

  const filtered = venues.filter(v =>
    v.name.toLowerCase().includes(filter.toLowerCase()) ||
    v.venue_id.toLowerCase().includes(filter.toLowerCase())
  );
  const groups = groupVenues(filtered);

  return (
    <div style={{
      position: 'fixed',
      inset: 0,
      background: 'rgba(0,0,0,0.6)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 100,
    }}>
      <div ref={ref} style={{
        background: 'var(--bg-secondary)',
        border: '1px solid var(--border-subtle)',
        width: 420,
        maxHeight: '70vh',
        display: 'flex',
        flexDirection: 'column',
      }}>
        <div style={{
          padding: '12px 16px',
          borderBottom: '1px solid var(--border-subtle)',
        }}>
          <input
            type="text"
            placeholder="Search venues..."
            value={filter}
            onChange={e => setFilter(e.target.value)}
            autoFocus
            style={{
              width: '100%',
              background: 'var(--bg-tertiary)',
              border: '1px solid var(--border-subtle)',
              color: 'var(--text-primary)',
              padding: '8px 12px',
              fontSize: 12,
              fontFamily: "'JetBrains Mono', monospace",
              outline: 'none',
            }}
          />
        </div>

        <div style={{ overflowY: 'auto', flex: 1 }}>
          {TYPE_ORDER.map(group => {
            const items = groups[group];
            if (!items?.length) return null;
            return (
              <div key={group}>
                <div className="label" style={{
                  padding: '8px 16px 4px',
                  borderBottom: '1px solid var(--border-subtle)',
                }}>
                  {group}
                </div>
                {items.map(v => (
                  <button
                    key={v.venue_id}
                    onClick={() => { onSelect(v); onClose(); }}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      width: '100%',
                      padding: '8px 16px',
                      background: 'none',
                      border: 'none',
                      borderBottom: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)',
                      cursor: 'pointer',
                      fontSize: 12,
                      fontFamily: "'JetBrains Mono', monospace",
                      textAlign: 'left',
                    }}
                    onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-hover)'}
                    onMouseLeave={e => e.currentTarget.style.background = 'none'}
                  >
                    <span>{v.name}</span>
                    <span className="tabular-nums" style={{
                      color: 'var(--text-tertiary)',
                      fontSize: 11,
                    }}>
                      {v.capacity ? v.capacity.toLocaleString() : ''}
                    </span>
                  </button>
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
