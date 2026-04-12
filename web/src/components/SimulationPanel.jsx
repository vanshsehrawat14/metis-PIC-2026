import { useEffect, useRef } from 'react';
import MetricsCards from './MetricsCards';
import TemporalChart from './TemporalChart';
import StressTestView from './StressTestView';

// Topographic contour lines SVG (very low opacity background texture)
function TopoBackground() {
  return (
    <svg
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        opacity: 0.035,
        pointerEvents: 'none',
      }}
      xmlns="http://www.w3.org/2000/svg"
      preserveAspectRatio="xMidYMid slice"
    >
      {/* Topographic contour rings — organic closed curves suggesting terrain */}
      <ellipse cx="30%" cy="40%" rx="22%" ry="14%" fill="none" stroke="var(--border-subtle)" strokeWidth="1" />
      <ellipse cx="30%" cy="40%" rx="16%" ry="9%" fill="none" stroke="var(--border-subtle)" strokeWidth="1" />
      <ellipse cx="30%" cy="40%" rx="10%" ry="5%" fill="none" stroke="var(--border-subtle)" strokeWidth="1" />
      <ellipse cx="30%" cy="40%" rx="5%" ry="2.5%" fill="none" stroke="var(--border-subtle)" strokeWidth="1" />
      <ellipse cx="72%" cy="65%" rx="18%" ry="11%" fill="none" stroke="var(--border-subtle)" strokeWidth="1" />
      <ellipse cx="72%" cy="65%" rx="12%" ry="7%" fill="none" stroke="var(--border-subtle)" strokeWidth="1" />
      <ellipse cx="72%" cy="65%" rx="7%" ry="4%" fill="none" stroke="var(--border-subtle)" strokeWidth="1" />
      <ellipse cx="55%" cy="20%" rx="14%" ry="8%" fill="none" stroke="var(--border-subtle)" strokeWidth="1" />
      <ellipse cx="55%" cy="20%" rx="9%" ry="5%" fill="none" stroke="var(--border-subtle)" strokeWidth="1" />
      <ellipse cx="55%" cy="20%" rx="4%" ry="2.5%" fill="none" stroke="var(--border-subtle)" strokeWidth="1" />
      <ellipse cx="85%" cy="35%" rx="10%" ry="6%" fill="none" stroke="var(--border-subtle)" strokeWidth="1" />
      <ellipse cx="85%" cy="35%" rx="6%" ry="3.5%" fill="none" stroke="var(--border-subtle)" strokeWidth="1" />
      <ellipse cx="15%" cy="75%" rx="12%" ry="7%" fill="none" stroke="var(--border-subtle)" strokeWidth="1" />
      <ellipse cx="15%" cy="75%" rx="7%" ry="4%" fill="none" stroke="var(--border-subtle)" strokeWidth="1" />
    </svg>
  );
}

// Box-drawing empty state — terminal aesthetic
function EmptyState() {
  return (
    <div style={{
      flex: 1,
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      position: 'relative',
      overflow: 'hidden',
    }}>
      <TopoBackground />
      <pre style={{
        fontFamily: "'JetBrains Mono', monospace",
        fontSize: 13,
        lineHeight: 1.7,
        color: 'var(--text-tertiary)',
        opacity: 0.45,
        margin: 0,
        userSelect: 'none',
        letterSpacing: '0.02em',
      }}>
{`\u2554\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2557
\u2551   NO ACTIVE SCENARIO    \u2551
\u2551                          \u2551
\u2551   Run a simulation       \u2551
\u2551   to populate this       \u2551
\u2551   panel                  \u2551
\u255a\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u255d`}
      </pre>
    </div>
  );
}

// Scanning animation overlay — single horizontal line sweeping top→bottom
function ScanningOverlay() {
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 10,
        overflow: 'hidden',
      }}
    >
      <style>{`
        @keyframes scan-sweep {
          0%   { top: -3px; }
          100% { top: 100%; }
        }
        @media (prefers-reduced-motion: reduce) {
          @keyframes scan-sweep {
            0%, 100% { opacity: 0; }
          }
        }
      `}</style>
      <div style={{
        position: 'absolute',
        left: 0,
        right: 0,
        height: 3,
        background: 'var(--accent)',
        opacity: 0.08,
        filter: 'blur(2px)',
        animation: 'scan-sweep 2s linear infinite',
      }} />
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

export default function SimulationPanel({ simulationResults, temporalData, stressTestData, isProcessing }) {
  const hasResults = simulationResults || stressTestData;

  if (!hasResults) {
    return (
      <div style={{
        height: '100%',
        display: 'flex',
        position: 'relative',
        overflow: 'hidden',
      }}>
        {isProcessing && <ScanningOverlay />}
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
      position: 'relative',
      display: 'flex',
      flexDirection: 'column',
      gap: 0,
    }}>
      {isProcessing && <ScanningOverlay />}

      <div style={{ padding: '16px 16px 16px 16px', display: 'flex', flexDirection: 'column', gap: 0 }}>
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

        {/* Metrics cards — asymmetric: Wait Time is hero (flex 2) */}
        <MetricsCards metrics={metrics} />

        {/* Temporal chart — bleeds to right edge (no right padding) */}
        <div style={{ marginRight: -16 }}>
          <TemporalChart temporalData={temporalData} simulationResults={simulationResults} />
        </div>

        {/* Stress test results */}
        {stressTestData && <StressTestView data={stressTestData} />}

        {/* Recommendations */}
        <Recommendations recommendations={recommendations} />
      </div>
    </div>
  );
}
