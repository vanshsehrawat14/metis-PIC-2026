import { formatDollars, formatHES, statusColor, riskColor } from '../utils/formatters';

// Thin range bar: shows P10-P90 span, tick at mean
function RangeBar({ p10, p90, mean }) {
  if (p10 == null || p90 == null || mean == null) return null;
  const maxVal = Math.max(p90 * 1.25, 1);
  const norm = v => Math.max(0, Math.min(1, v / maxVal));
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 5 }}>
      <span style={{ fontSize: 10, color: 'var(--text-tertiary)', width: 52, fontFamily: "'JetBrains Mono', monospace" }}>
        P10: {p10.toFixed(1)}
      </span>
      <div style={{ flex: 1, height: 3, background: 'var(--border-subtle)', position: 'relative' }}>
        {/* P10–P90 band */}
        <div style={{
          position: 'absolute',
          left: `${norm(p10) * 100}%`,
          width: `${(norm(p90) - norm(p10)) * 100}%`,
          height: '100%',
          background: 'var(--text-tertiary)',
          opacity: 0.5,
        }} />
        {/* Mean tick */}
        <div style={{
          position: 'absolute',
          left: `${norm(mean) * 100}%`,
          transform: 'translateX(-50%)',
          width: 2,
          height: 7,
          background: 'var(--accent)',
          top: -2,
        }} />
      </div>
      <span style={{ fontSize: 10, color: 'var(--text-tertiary)', width: 52, textAlign: 'right', fontFamily: "'JetBrains Mono', monospace" }}>
        P90: {p90.toFixed(1)}
      </span>
    </div>
  );
}

function Row({ label, value, unit, dotColor, statusLabel, children, noBorder }) {
  return (
    <div style={{
      padding: '9px 0',
      borderBottom: noBorder ? 'none' : '1px solid var(--border-subtle)',
    }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
        <span style={{
          fontSize: 9,
          fontWeight: 500,
          letterSpacing: '0.12em',
          textTransform: 'uppercase',
          color: 'var(--text-tertiary)',
          fontFamily: "'JetBrains Mono', monospace",
          width: 116,
          flexShrink: 0,
        }}>
          {label}
        </span>
        <span className="tabular-nums" style={{
          fontSize: 22,
          fontWeight: 300,
          color: 'var(--text-primary)',
          lineHeight: 1,
          fontFamily: "'JetBrains Mono', monospace",
        }}>
          {value}
        </span>
        {unit && (
          <span style={{ fontSize: 11, color: 'var(--text-secondary)', fontFamily: "'JetBrains Mono', monospace" }}>
            {unit}
          </span>
        )}
        {dotColor && statusLabel && (
          <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
            <span className="status-dot" style={{ background: dotColor }} />
            <span style={{ color: dotColor, fontSize: 10, fontWeight: 500, letterSpacing: '0.08em', fontFamily: "'JetBrains Mono', monospace" }}>
              {statusLabel}
            </span>
          </span>
        )}
      </div>
      {children}
    </div>
  );
}

export default function Readout({ results }) {
  if (!results) return null;

  const metrics = results.metrics || {};
  const op = metrics.operational || {};
  const exp = metrics.experience || {};
  const safety = metrics.safety || {};
  const rev = metrics.revenue || {};
  const fruin = metrics.fruin || {};

  const waitMean = op.wait_time?.mean;
  const waitP10 = op.wait_time?.p10;
  const waitP90 = op.wait_time?.p90;

  const hes = exp.hes;
  const hesInfo = formatHES(hes);

  const riskLevel = safety.risk_level || 'LOW';
  const srs = safety.srs;

  const totalLoss = rev.total_current_event_loss || 0;

  // Top bottleneck node from simulation
  const nodeMetrics = results.simulation?.node_metrics || {};
  const topNodes = Object.entries(nodeMetrics)
    .sort((a, b) => (b[1].util_mean || 0) - (a[1].util_mean || 0));
  const [bottleneckId, bottleneckData] = topNodes[0] || [];

  // Fruin grade distribution
  const gradeDist = fruin.grade_distribution || {};
  const worstGrade = fruin.worst_grade;

  return (
    <div style={{ fontFamily: "'JetBrains Mono', monospace" }}>
      {/* Venue + scenario header */}
      {results.venue_name && (
        <div style={{ marginBottom: 12, paddingBottom: 10, borderBottom: '1px solid var(--border-subtle)' }}>
          <div style={{
            fontFamily: "'Instrument Serif', serif",
            fontSize: 18,
            color: 'var(--text-primary)',
            lineHeight: 1.2,
          }}>
            {results.venue_name}
          </div>
          <div style={{
            fontSize: 10,
            color: 'var(--text-tertiary)',
            letterSpacing: '0.06em',
            marginTop: 4,
          }}>
            {results.parameters?.attendance?.toLocaleString()} attendees
            {' · '}
            {(results.parameters?.event_type || '').toUpperCase()}
            {results.computation_time_ms != null
              ? ` · ${results.computation_time_ms.toFixed(0)}ms`
              : ''}
          </div>
        </div>
      )}

      {/* WAIT TIME */}
      {waitMean != null && (
        <Row
          label="Wait Time"
          value={waitMean.toFixed(1)}
          unit="min"
          dotColor={statusColor('wait', waitMean)}
          statusLabel={waitMean < 10 ? 'LOW' : waitMean < 20 ? 'MODERATE' : 'HIGH'}
        >
          <RangeBar p10={waitP10} p90={waitP90} mean={waitMean} />
        </Row>
      )}

      {/* EXPERIENCE */}
      {hes != null && (
        <Row
          label="Experience"
          value={hesInfo.score}
          unit="/ 100"
          dotColor={statusColor('hes', hes)}
          statusLabel={hesInfo.grade.toUpperCase()}
        >
          <div style={{ fontSize: 10, color: 'var(--text-tertiary)', marginTop: 4 }}>
            HES · Human Experience Score
          </div>
        </Row>
      )}

      {/* SAFETY */}
      {srs != null && (
        <Row
          label="Safety"
          value={srs.toFixed(2)}
          unit="SRS"
          dotColor={riskColor(riskLevel)}
          statusLabel={riskLevel}
        >
          <div style={{ fontSize: 10, color: 'var(--text-tertiary)', marginTop: 4, display: 'flex', gap: 16 }}>
            {safety.crush_risk != null && <span>Crush: {safety.crush_risk.toFixed(2)}</span>}
            {safety.flow_risk != null && <span>Flow: {safety.flow_risk.toFixed(2)}</span>}
            {safety.evac_risk != null && <span>Evac: {safety.evac_risk.toFixed(2)}</span>}
          </div>
        </Row>
      )}

      {/* REVENUE IMPACT */}
      {totalLoss > 0 && (
        <Row
          label="Revenue Impact"
          value={formatDollars(totalLoss)}
          unit="est. loss"
          dotColor={
            totalLoss > 100000 ? 'var(--status-danger)'
            : totalLoss > 30000 ? 'var(--status-warn)'
            : 'var(--status-safe)'
          }
          statusLabel={
            totalLoss > 100000 ? 'SIGNIFICANT'
            : totalLoss > 30000 ? 'MODERATE'
            : 'MINIMAL'
          }
        >
          <div style={{ fontSize: 10, color: 'var(--text-tertiary)', marginTop: 4, display: 'flex', gap: 16 }}>
            {rev.concession_loss != null && <span>Concession: {formatDollars(rev.concession_loss)}</span>}
            {rev.merch_loss != null && <span>Merch: {formatDollars(rev.merch_loss)}</span>}
          </div>
        </Row>
      )}

      {/* BOTTLENECK */}
      {bottleneckId && (
        <Row
          label="Bottleneck"
          value={bottleneckId.replace(/_/g, ' ')}
          unit=""
          dotColor={
            (bottleneckData.util_mean || 0) >= 0.9 ? 'var(--status-danger)'
            : (bottleneckData.util_mean || 0) >= 0.7 ? 'var(--status-warn)'
            : 'var(--status-safe)'
          }
          statusLabel={`${((bottleneckData.util_mean || 0) * 100).toFixed(0)}% UTIL`}
        >
          {bottleneckData.bottleneck_frequency != null && (
            <div style={{ fontSize: 10, color: 'var(--text-tertiary)', marginTop: 4 }}>
              Bottleneck in {(bottleneckData.bottleneck_frequency * 100).toFixed(0)}% of MC trials
            </div>
          )}
        </Row>
      )}

      {/* FRUIN LOS */}
      {worstGrade && (
        <Row label="Fruin LOS" value={`LOS ${worstGrade}`} unit="" noBorder>
          <div style={{ fontSize: 10, color: 'var(--text-tertiary)', marginTop: 4, display: 'flex', gap: 10 }}>
            {['A', 'B', 'C', 'D', 'E', 'F'].map(g => (
              <span key={g} style={{
                color: (gradeDist[g] || 0) > 0
                  ? (g >= 'D' ? 'var(--status-danger)' : g >= 'C' ? 'var(--status-warn)' : 'var(--status-safe)')
                  : 'var(--border-active)',
              }}>
                {g}:{gradeDist[g] || 0}
              </span>
            ))}
          </div>
        </Row>
      )}
    </div>
  );
}
