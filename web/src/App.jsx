import Header from './components/Header';
import ChatInterface from './components/ChatInterface';
import SimulationPanel from './components/SimulationPanel';
import { useChat } from './hooks/useChat';

export default function App() {
  const {
    messages,
    isProcessing,
    activeTools,
    simulationResults,
    temporalData,
    stressTestData,
    sendMessage,
    reset,
  } = useChat();

  return (
    <div style={{
      height: '100vh',
      display: 'flex',
      flexDirection: 'column',
      background: 'var(--bg-primary)',
    }}>
      <Header />

      <div style={{
        flex: 1,
        display: 'flex',
        overflow: 'hidden',
        minHeight: 0,
      }}>
        {/* Chat panel — fixed 440px */}
        <div style={{
          width: 440,
          flexShrink: 0,
          background: 'var(--bg-secondary)',
          borderRight: '1px solid var(--border-subtle)',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 0 40px rgba(0,0,0,0.5)',
          zIndex: 2,
        }}>
          <ChatInterface
            messages={messages}
            isProcessing={isProcessing}
            activeTools={activeTools}
            onSendMessage={sendMessage}
            onReset={reset}
          />
        </div>

        {/* Simulation panel — fills remaining */}
        <div style={{
          flex: 1,
          minWidth: 0,
          background: 'var(--bg-primary)',
          position: 'relative',
        }}>
          <SimulationPanel
            simulationResults={simulationResults}
            temporalData={temporalData}
            stressTestData={stressTestData}
            isProcessing={isProcessing}
          />
        </div>
      </div>
    </div>
  );
}
