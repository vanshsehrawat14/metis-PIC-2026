import { useSimulation } from './hooks/useSimulation';
import Header from './components/Header';
import ScenarioBar from './components/ScenarioBar';
import Readout from './components/Readout';
import ComparisonView from './components/ComparisonView';
import Timeline from './components/Timeline';
import Recommendations from './components/Recommendations';
import CommandInput from './components/CommandInput';
import LogPanel from './components/LogPanel';
import StressTestView from './components/StressTestView';

export default function App() {
  const sim = useSimulation();

  return (
    <div style={{
      height: '100vh',
      display: 'flex',
      flexDirection: 'column',
      background: 'var(--bg-primary)',
      overflow: 'hidden',
    }}>
      <Header />

      <ScenarioBar
        onSimulate={sim.runSimulation}
        onStressTest={sim.runStressTest}
        isProcessing={sim.isProcessing}
        scenarioParams={sim.simResults?.parameters}
      />

      {/* 2px pulse bar during processing */}
      {sim.isProcessing && <div className="processing-bar" style={{ flexShrink: 0 }} />}

      {/* Results workspace — scrollable */}
      <div style={{
        flex: 1,
        overflowY: 'auto',
        minHeight: 0,
      }}>
        {!sim.hasResults && sim.log.length === 0 ? (
          /* Empty state */
          <div style={{ padding: '24px', lineHeight: 1.6 }}>
            <span style={{
              color: 'var(--accent)',
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: 13,
            }}>{'>'}</span>
            <span style={{
              color: 'var(--text-tertiary)',
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: 13,
              marginLeft: 8,
            }}>
              configure a scenario above and press SIMULATE
            </span>
          </div>
        ) : (
          <div>
            {/* Main 2-col grid — only when results exist */}
            {sim.hasResults && (
              <div style={{
                display: 'grid',
                gridTemplateColumns: '55fr 45fr',
                gap: 24,
                padding: '24px 24px 16px',
                alignItems: 'start',
              }}>
                {/* Left: Readout / ComparisonView / StressTestView */}
                <div>
                  {sim.viewMode === 'stress' ? (
                    <StressTestView data={sim.stressData} onBack={sim.backToResults} />
                  ) : sim.baselineResults ? (
                    <ComparisonView baseline={sim.baselineResults} modified={sim.simResults} />
                  ) : (
                    <Readout results={sim.simResults} />
                  )}
                </div>

                {/* Right: Timeline */}
                <Timeline
                  temporalData={sim.temporalData}
                  simulationResults={sim.simResults}
                />
              </div>
            )}

            {/* Recommendations — full width */}
            {sim.viewMode !== 'stress' &&
              sim.simResults?.metrics?.recommendations?.length > 0 && (
                <Recommendations
                  recommendations={sim.simResults.metrics.recommendations}
                />
              )}

            {/* Command input — visible once results exist */}
            {sim.hasResults && (
              <CommandInput
                onSubmit={sim.runCommand}
                isProcessing={sim.isProcessing}
              />
            )}

            {/* Log — visible whenever there are entries */}
            {sim.log.length > 0 && (
              <LogPanel entries={sim.log} />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
