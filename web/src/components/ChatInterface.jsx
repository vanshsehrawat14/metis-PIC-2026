import { useState, useRef, useEffect, useCallback } from 'react';

const EXAMPLE_PROMPTS = [
  'Simulate a sold-out UFC at T-Mobile Arena',
  'What staffing do I need for 60K at Allegiant?',
  'Run stress tests on The Sphere',
  'Compare gate configurations for a concert',
];

function formatMessageContent(text) {
  if (!text) return null;

  const lines = text.split('\n');
  const elements = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const parts = [];
    let remaining = line;
    let key = 0;

    while (remaining.length > 0) {
      const boldMatch = remaining.match(/\*\*(.+?)\*\*/);
      if (boldMatch) {
        const idx = remaining.indexOf(boldMatch[0]);
        if (idx > 0) {
          parts.push(<span key={key++}>{processInline(remaining.slice(0, idx))}</span>);
        }
        parts.push(
          <span key={key++} style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
            {boldMatch[1]}
          </span>
        );
        remaining = remaining.slice(idx + boldMatch[0].length);
      } else {
        parts.push(<span key={key++}>{processInline(remaining)}</span>);
        remaining = '';
      }
    }

    elements.push(
      <div key={i} style={{ marginBottom: line.trim() === '' ? 8 : 2 }}>
        {parts.length > 0 ? parts : '\u00A0'}
      </div>
    );
  }

  return elements;
}

function processInline(text) {
  const riskPattern = /(LOW|MODERATE|ELEVATED|HIGH|CRITICAL)/g;
  const parts = [];
  let lastIdx = 0;
  let match;

  while ((match = riskPattern.exec(text)) !== null) {
    if (match.index > lastIdx) {
      parts.push(text.slice(lastIdx, match.index));
    }
    const level = match[1];
    const color = {
      LOW: 'var(--status-safe)', MODERATE: 'var(--status-safe)',
      ELEVATED: 'var(--status-warn)', HIGH: 'var(--status-danger)',
      CRITICAL: 'var(--status-danger)',
    }[level] || 'var(--text-secondary)';

    parts.push(
      <span key={match.index} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
        <span className="status-dot" style={{ background: color }} />
        <span style={{ color }}>{level}</span>
      </span>
    );
    lastIdx = match.index + match[0].length;
  }

  if (lastIdx < text.length) {
    parts.push(text.slice(lastIdx));
  }

  return parts.length > 0 ? parts : text;
}

function ToolLabel({ text }) {
  const isSearch = text.startsWith('Searched:');
  return (
    <div style={{
      fontSize: 11,
      fontStyle: 'italic',
      color: isSearch ? 'var(--accent)' : 'var(--text-tertiary)',
      padding: '3px 0',
      display: 'flex',
      alignItems: 'center',
      gap: 6,
      opacity: isSearch ? 0.7 : 1,
    }}>
      <span style={{
        display: 'inline-block',
        width: 4,
        height: 4,
        background: isSearch ? 'var(--accent)' : 'var(--accent)',
        borderRadius: '50%',
        opacity: 0.6,
        flexShrink: 0,
      }} />
      {text}
    </div>
  );
}

function ThinkingIndicator() {
  return (
    <div style={{ marginBottom: 16 }}>
      <div style={{
        color: 'var(--text-tertiary)',
        fontSize: 11,
        fontStyle: 'italic',
        display: 'flex',
        alignItems: 'center',
        gap: 8,
      }}>
        <span style={{ letterSpacing: '0.1em' }}>Metis is thinking</span>
        <ThinkingDots />
      </div>
    </div>
  );
}

function ThinkingDots() {
  return (
    <span style={{ display: 'inline-flex', gap: 3, alignItems: 'center' }}>
      {[0, 1, 2].map(i => (
        <span
          key={i}
          style={{
            display: 'inline-block',
            width: 3,
            height: 3,
            borderRadius: '50%',
            background: 'var(--text-tertiary)',
            animation: `thinking-dot 1.2s ease-in-out ${i * 0.2}s infinite`,
          }}
        />
      ))}
      <style>{`
        @keyframes thinking-dot {
          0%, 80%, 100% { opacity: 0.2; transform: translateY(0); }
          40% { opacity: 1; transform: translateY(-2px); }
        }
        @media (prefers-reduced-motion: reduce) {
          @keyframes thinking-dot {
            0%, 100% { opacity: 0.5; }
          }
        }
      `}</style>
    </span>
  );
}

export default function ChatInterface({ messages, isProcessing, activeTools, onSendMessage, onReset }) {
  const [input, setInput] = useState('');
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isProcessing]);

  const handleSubmit = useCallback(() => {
    const text = input.trim();
    if (!text || isProcessing) return;
    onSendMessage(text);
    setInput('');
  }, [input, isProcessing, onSendMessage]);

  const handleKeyDown = useCallback((e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  }, [handleSubmit]);

  const handlePromptClick = useCallback((prompt) => {
    if (isProcessing) return;
    onSendMessage(prompt);
  }, [isProcessing, onSendMessage]);

  const isEmpty = messages.length === 0;

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      height: '100%',
      position: 'relative',
    }}>
      {/* Processing pulse bar */}
      {isProcessing && <div className="processing-bar" />}

      {/* Conversation header — only when there are messages */}
      {!isEmpty && (
        <div style={{
          padding: '8px 20px',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexShrink: 0,
        }}>
          <span className="label">Conversation</span>
          <button
            onClick={onReset}
            disabled={isProcessing}
            aria-label="Start a new session"
            style={{
              background: 'none',
              border: '1px solid var(--border-subtle)',
              color: 'var(--text-tertiary)',
              fontSize: 10,
              fontFamily: "'JetBrains Mono', monospace",
              fontWeight: 500,
              letterSpacing: '0.10em',
              textTransform: 'uppercase',
              padding: '4px 10px',
              cursor: isProcessing ? 'not-allowed' : 'pointer',
              opacity: isProcessing ? 0.4 : 1,
              transition: 'all 200ms ease',
            }}
            onMouseEnter={e => {
              if (!isProcessing) {
                e.currentTarget.style.borderColor = 'var(--border-active)';
                e.currentTarget.style.color = 'var(--text-secondary)';
              }
            }}
            onMouseLeave={e => {
              e.currentTarget.style.borderColor = 'var(--border-subtle)';
              e.currentTarget.style.color = 'var(--text-tertiary)';
            }}
          >
            New Session
          </button>
        </div>
      )}

      {/* Messages area */}
      <div style={{
        flex: 1,
        overflowY: 'auto',
        padding: '16px 20px',
        display: 'flex',
        flexDirection: 'column',
      }}>
        {isEmpty ? (
          <div style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 24,
          }}>
            <div style={{
              fontFamily: "'Instrument Serif', serif",
              fontSize: 32,
              color: 'var(--text-tertiary)',
              letterSpacing: '0.04em',
            }}>
              METIS
            </div>
            <div style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              width: '100%',
              maxWidth: 360,
            }}>
              {EXAMPLE_PROMPTS.map((prompt, i) => (
                <button
                  key={i}
                  onClick={() => handlePromptClick(prompt)}
                  style={{
                    background: 'none',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-secondary)',
                    padding: '8px 16px',
                    fontSize: 12,
                    fontFamily: "'JetBrains Mono', monospace",
                    cursor: 'pointer',
                    textAlign: 'left',
                    transition: 'all 200ms ease',
                  }}
                  onMouseEnter={e => {
                    e.currentTarget.style.background = 'var(--bg-hover)';
                    e.currentTarget.style.borderColor = 'var(--border-active)';
                    e.currentTarget.style.color = 'var(--text-primary)';
                  }}
                  onMouseLeave={e => {
                    e.currentTarget.style.background = 'none';
                    e.currentTarget.style.borderColor = 'var(--border-subtle)';
                    e.currentTarget.style.color = 'var(--text-secondary)';
                  }}
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            {messages.map((msg, i) => (
              <div key={i} style={{ marginBottom: 16 }}>
                {msg.role === 'user' ? (
                  <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <div style={{
                      background: 'var(--bg-tertiary)',
                      border: '1px solid var(--border-subtle)',
                      padding: '12px 16px',
                      maxWidth: '85%',
                      fontSize: 13,
                      lineHeight: 1.5,
                    }}>
                      {msg.content}
                    </div>
                  </div>
                ) : (
                  <div>
                    {msg.tools?.map((tool, j) => (
                      <ToolLabel key={j} text={tool} />
                    ))}
                    <div style={{
                      color: msg.isError ? 'var(--status-danger)' : 'var(--text-primary)',
                      fontSize: 13,
                      lineHeight: 1.6,
                      opacity: msg.isError ? 0.8 : 1,
                      marginTop: msg.tools?.length ? 6 : 0,
                    }}>
                      {formatMessageContent(msg.content)}
                    </div>
                  </div>
                )}
              </div>
            ))}

            {/* Active tool indicators while processing */}
            {isProcessing && activeTools.length > 0 && activeTools.map((tool, i) => (
              <ToolLabel key={i} text={tool} />
            ))}

            {/* Thinking indicator */}
            {isProcessing && <ThinkingIndicator />}
          </>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input bar */}
      <div style={{
        padding: '12px 16px',
        background: 'var(--bg-tertiary)',
        borderTop: '1px solid var(--border-subtle)',
        display: 'flex',
        gap: 8,
        alignItems: 'flex-end',
        flexShrink: 0,
      }}>
        <textarea
          ref={inputRef}
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask Metis..."
          disabled={isProcessing}
          rows={1}
          aria-label="Message input"
          style={{
            flex: 1,
            background: 'transparent',
            border: 'none',
            color: 'var(--text-primary)',
            fontSize: 13,
            fontFamily: "'JetBrains Mono', monospace",
            resize: 'none',
            outline: 'none',
            lineHeight: 1.5,
            opacity: isProcessing ? 0.5 : 1,
            maxHeight: 120,
          }}
          onInput={e => {
            e.target.style.height = 'auto';
            e.target.style.height = Math.min(e.target.scrollHeight, 120) + 'px';
          }}
        />
        <button
          onClick={handleSubmit}
          disabled={isProcessing || !input.trim()}
          aria-label="Send message"
          style={{
            width: 36,
            height: 36,
            background: isProcessing || !input.trim() ? 'var(--border-subtle)' : 'var(--accent)',
            border: 'none',
            color: '#fff',
            cursor: isProcessing || !input.trim() ? 'not-allowed' : 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 16,
            flexShrink: 0,
            transition: 'background 200ms ease',
          }}
        >
          &rarr;
        </button>
      </div>
    </div>
  );
}
