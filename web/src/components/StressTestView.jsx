import { motion } from 'framer-motion';

const TEST_LABELS = {
  gate_failure: 'Gate Failure',
  extreme_heat: 'Extreme Heat',
  transit_shutdown: 'Transit Shutdown',
  staffing_cut: 'Staffing Cut',
  mass_egress: 'Mass Egress',
  compound: 'Compound',
};

function severity(delta) {
  // Normalize degradation to 0-1 for bar width
  const waitDelta = delta?.wait_mean || 0;
  const hesDelta = delta?.hes_mean || 0;
  // Use worst of wait increase or HES decrease
  const waitSev = Math.min(waitDelta / 30, 1);
  const hesSev = Math.min(Math.abs(Math.min(hesDelta, 0)) / 40, 1);
  return Math.max(waitSev, hesSev, 0.05);
}

function impactText(delta) {
  const waitDelta = delta?.wait_mean;
  const hesDelta = delta?.hes_mean;
  if (waitDelta != null && Math.abs(waitDelta) > 0.5) {
    return `Wait ${waitDelta > 0 ? '+' : ''}${waitDelta.toFixed(1)} min`;
  }
  if (hesDelta != null && Math.abs(hesDelta) > 1) {
    return `HES ${hesDelta > 0 ? '+' : ''}${hesDelta.toFixed(0)} pts`;
  }
  return 'Minimal impact';
}

function riskLevel(sev) {
  if (sev >= 0.7) return { label: 'CRIT', color: 'var(--status-danger)' };
  if (sev >= 0.4) return { label: 'WARN', color: 'var(--status-warn)' };
  return { label: 'MOD', color: 'var(--status-safe)' };
}

export default function StressTestView({ data }) {
  if (!data?.stress_results) return null;

  const results = data.stress_results;
  const resilience = data.resilience_score;
  const tests = Object.entries(results);

  return (
    <div style={{
      background: 'var(--bg-secondary)',
      border: '1px solid var(--border-subtle)',
      padding: '16px 20px',
      marginBottom: 8,
    }}>
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'baseline',
        marginBottom: 16,
      }}>
        <div className="label">Resilience Profile</div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
          <span className="label">Score:</span>
          <span className="tabular-nums" style={{
            fontSize: 22,
            fontWeight: 300,
            color: resilience >= 70 ? 'var(--status-safe)' :
                   resilience >= 40 ? 'var(--status-warn)' : 'var(--status-danger)',
          }}>
            {resilience?.toFixed(0) || '--'}
          </span>
          <span style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>/ 100</span>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {tests.map(([testName, testData], i) => {
          const sev = severity(testData.delta);
          const risk = riskLevel(sev);
          const impact = impactText(testData.delta);

          return (
            <div key={testName} style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              fontSize: 11,
            }}>
              <div style={{
                width: 120,
                flexShrink: 0,
                color: 'var(--text-secondary)',
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
                fontSize: 10,
                fontWeight: 500,
              }}>
                {TEST_LABELS[testName] || testName}
              </div>

              <div style={{
                flex: 1,
                height: 12,
                background: 'var(--bg-primary)',
                position: 'relative',
                overflow: 'hidden',
              }}>
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${sev * 100}%` }}
                  transition={{ duration: 0.5, delay: i * 0.05, ease: 'easeOut' }}
                  style={{
                    height: '100%',
                    background: sev >= 0.7 ? 'var(--status-danger)' :
                               sev >= 0.4 ? 'var(--status-warn)' : 'var(--accent)',
                    opacity: 0.7,
                  }}
                />
              </div>

              <div className="tabular-nums" style={{
                width: 130,
                flexShrink: 0,
                color: 'var(--text-secondary)',
                textAlign: 'right',
              }}>
                {impact}
              </div>

              <div style={{
                display: 'flex',
                alignItems: 'center',
                width: 50,
                flexShrink: 0,
              }}>
                <span className="status-dot" style={{ background: risk.color }} />
                <span style={{ color: risk.color, fontSize: 10, fontWeight: 500 }}>
                  {risk.label}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
