import MetricsCards from './MetricsCards';
import TemporalChart from './TemporalChart';
import StressTestView from './StressTestView';

function EmptyState() {
  return (
    <div style={{
      flex: 1,
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 16,
    }}>
      {/* Decorative waveform SVG */}
      <svg width="200" height="60" viewBox="0 0 200 60" fill="none">
        <path
          d="M0 30 Q25 10, 50 30 T100 30 T150 30 T200 30"
          stroke="var(--border-subtle)"
          strokeWidth="1"
          fill="none"
        />
        <path
          d="M0 35 Q25 50, 50 35 T100 35 T150 35 T200 35"
          stroke="var(--border-subtle)"
          strokeWidth="1"
          fill="none"
          opacity="0.5"
        />
      </svg>
      <div style={{
        fontSize: 12,
        color: 'var(--text-tertiary)',
      }}>
        Run a simulation to see results
      </div>
    </div>
  );
}

function Recommendations({ recommendations }) {
  if (!recommendations?.length) return null;

  return (
    <div style={{
      background: 'var(--bg-secondary)',
      border: '1px solid var(--border-subtle)',
      padding: '16px 20px',
    }}>
      <div className="label" style={{ marginBottom: 12 }}>Recommendations</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {recommendations.slice(0, 5).map((rec, i) => {
          const categoryColors = {
            safety: 'var(--status-danger)',
            revenue: 'var(--status-warn)',
            experience: 'var(--accent)',
            congestion: 'var(--status-warn)',
          };
          const dotColor = categoryColors[rec.category] || 'var(--text-tertiary)';

          return (
            <div key={i} style={{
              display: 'flex',
              gap: 10,
              fontSize: 12,
              lineHeight: 1.5,
            }}>
              <div style={{
                flexShrink: 0,
                width: 20,
                textAlign: 'right',
                color: 'var(--text-tertiary)',
                fontWeight: 500,
              }}>
                {rec.priority || i + 1}.
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ color: 'var(--text-primary)' }}>
                  {rec.action}
                </div>
                {rec.expected_impact && (
                  <div style={{
                    fontSize: 11,
                    color: 'var(--text-secondary)',
                    marginTop: 2,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 4,
                  }}>
                    <span className="status-dot" style={{ background: dotColor }} />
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

export default function SimulationPanel({ simulationResults, temporalData, stressTestData }) {
  const hasResults = simulationResults || stressTestData;

  if (!hasResults) {
    return (
      <div style={{
        height: '100%',
        display: 'flex',
      }}>
        <EmptyState />
      </div>
    );
  }

  const metrics = simulationResults?.metrics;
  const recommendations = metrics?.recommendations;

  return (
    <div style={{
      height: '100%',
      overflowY: 'auto',
      padding: 16,
      display: 'flex',
      flexDirection: 'column',
      gap: 0,
    }}>
      {/* Venue + parameters label */}
      {simulationResults?.venue_name && (
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'baseline',
          marginBottom: 8,
          padding: '0 4px',
        }}>
          <div style={{
            fontFamily: "'Instrument Serif', serif",
            fontSize: 18,
            color: 'var(--text-primary)',
          }}>
            {simulationResults.venue_name}
          </div>
          <div style={{
            fontSize: 10,
            color: 'var(--text-tertiary)',
            letterSpacing: '0.06em',
          }}>
            {simulationResults.parameters?.attendance?.toLocaleString()} attendees
            {' \u00B7 '}
            {simulationResults.parameters?.event_type}
            {simulationResults.computation_time_ms && (
              <span> {' \u00B7 '} {simulationResults.computation_time_ms.toFixed(0)}ms</span>
            )}
          </div>
        </div>
      )}

      {/* Metrics cards */}
      <MetricsCards metrics={metrics} />

      {/* Temporal chart or utilization bar chart */}
      <TemporalChart temporalData={temporalData} simulationResults={simulationResults} />

      {/* Stress test results */}
      {stressTestData && <StressTestView data={stressTestData} />}

      {/* Recommendations */}
      <Recommendations recommendations={recommendations} />
    </div>
  );
}
