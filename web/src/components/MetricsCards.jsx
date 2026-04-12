import { formatWait, formatHES, formatDollars, statusColor, statusLabel, riskColor } from '../utils/formatters';

function MetricCard({ label, value, subtext, statusDotColor, statusText, flex }) {
  return (
    <div style={{
      background: 'var(--bg-secondary)',
      border: '1px solid var(--border-subtle)',
      padding: '16px 20px',
      flex: flex || 1,
      minWidth: 0,
    }}>
      <div className="label" style={{ marginBottom: 8 }}>{label}</div>
      <div className="tabular-nums" style={{
        fontSize: 28,
        fontWeight: 300,
        lineHeight: 1.1,
        color: 'var(--text-primary)',
        marginBottom: 4,
      }}>
        {value}
      </div>
      {subtext && (
        <div className="tabular-nums" style={{
          fontSize: 11,
          color: 'var(--text-secondary)',
          marginBottom: 6,
        }}>
          {subtext}
        </div>
      )}
      {statusText && (
        <div style={{ display: 'flex', alignItems: 'center', fontSize: 11 }}>
          <span className="status-dot" style={{ background: statusDotColor }} />
          <span style={{ color: statusDotColor }}>{statusText}</span>
        </div>
      )}
    </div>
  );
}

export default function MetricsCards({ metrics }) {
  if (!metrics) return null;

  const op = metrics.operational || {};
  const exp = metrics.experience || {};
  const safety = metrics.safety || {};
  const rev = metrics.revenue || {};

  const waitMean = op.wait_time?.mean;
  const waitP10 = op.wait_time?.p10;
  const waitP90 = op.wait_time?.p90;
  const hes = exp.hes;
  const hesInfo = formatHES(hes);
  const riskLevel = safety.risk_level || 'LOW';
  const totalLoss = rev.total_current_event_loss || 0;

  // Revenue percentage (approx — per-event baseline ~$500K for large venue)
  const revPct = totalLoss > 0 ? Math.min((totalLoss / 500000) * 100, 100) : 0;

  return (
    <div style={{
      display: 'flex',
      gap: 8,
      marginBottom: 8,
    }}>
      {/* WAIT TIME: hero card, 40% width (flex: 2 of 5 units) */}
      <MetricCard
        flex="2"
        label="Wait Time"
        value={formatWait(waitMean)}
        subtext={waitP10 != null ? `P10: ${waitP10.toFixed(1)} min  ·  P90: ${waitP90.toFixed(1)} min` : null}
        statusDotColor={statusColor('wait', waitMean)}
        statusText={statusLabel('wait', waitMean)}
      />
      <MetricCard
        label="Experience"
        value={hesInfo.score}
        subtext={`HES \u00B7 Human Experience Score`}
        statusDotColor={statusColor('hes', hes)}
        statusText={hesInfo.grade}
      />
      <MetricCard
        label="Safety Risk"
        value={riskLevel}
        subtext={safety.srs != null ? `SRS: ${safety.srs.toFixed(2)}` : null}
        statusDotColor={riskColor(riskLevel)}
        statusText={riskLevel === 'LOW' || riskLevel === 'MODERATE' ? 'Acceptable' : 'Action Required'}
      />
      <MetricCard
        label="Revenue Impact"
        value={formatDollars(totalLoss)}
        subtext="Estimated loss per event"
        statusDotColor={statusColor('revenue', revPct)}
        statusText={statusLabel('revenue', revPct)}
      />
    </div>
  );
}
