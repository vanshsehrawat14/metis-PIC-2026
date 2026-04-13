const CATEGORY_COLORS = {
  safety: 'var(--status-danger)',
  revenue: 'var(--status-warn)',
  experience: 'var(--accent)',
  congestion: 'var(--status-warn)',
  merch: 'var(--text-secondary)',
};

export default function Recommendations({ recommendations }) {
  if (!recommendations?.length) return null;

  return (
    <div style={{ padding: '0 24px 16px' }}>
      <div style={{
        fontSize: 9,
        fontWeight: 500,
        letterSpacing: '0.12em',
        textTransform: 'uppercase',
        color: 'var(--text-tertiary)',
        fontFamily: "'JetBrains Mono', monospace",
        marginBottom: 12,
      }}>
        Recommendations
      </div>

      <div>
        {recommendations.slice(0, 5).map((rec, i) => {
          const catColor = CATEGORY_COLORS[rec.category] || 'var(--text-tertiary)';
          const isLast = i === recommendations.slice(0, 5).length - 1;

          return (
            <div
              key={i}
              style={{
                display: 'grid',
                gridTemplateColumns: '28px 88px 1fr',
                gap: '0 12px',
                padding: '10px 0',
                borderBottom: isLast ? 'none' : '1px solid var(--border-subtle)',
                alignItems: 'start',
              }}
            >
              <span style={{
                fontSize: 18,
                color: 'var(--text-tertiary)',
                fontWeight: 300,
                fontFamily: "'JetBrains Mono', monospace",
                lineHeight: 1.2,
              }}>
                {String(i + 1).padStart(2, '0')}
              </span>

              <span style={{
                fontSize: 9,
                fontWeight: 500,
                letterSpacing: '0.12em',
                textTransform: 'uppercase',
                color: catColor,
                fontFamily: "'JetBrains Mono', monospace",
                paddingTop: 3,
                lineHeight: 1.4,
              }}>
                {(rec.category || 'general').toUpperCase()}
              </span>

              <div>
                <div style={{
                  fontSize: 13,
                  color: 'var(--text-primary)',
                  lineHeight: 1.4,
                  fontFamily: "'JetBrains Mono', monospace",
                }}>
                  {rec.action}
                </div>
                {rec.expected_impact && (
                  <div style={{
                    fontSize: 11,
                    color: 'var(--text-secondary)',
                    marginTop: 3,
                    fontFamily: "'JetBrains Mono', monospace",
                  }}>
                    {rec.expected_impact}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
