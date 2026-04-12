import { useState, useRef, useEffect, useCallback } from 'react';

const EXAMPLE_PROMPTS = [
  'Simulate a sold-out UFC at T-Mobile Arena',
  'What staffing do I need for 60K at Allegiant?',
  'Run stress tests on The Sphere',
  'Compare gate configurations for a concert',
];

// ── DataChip: inline data visualization within message text ───────────────────
function DataChip({ value, unit, status }) {
  const borderColor = {
    safe: 'var(--status-safe)',
    warn: 'var(--status-warn)',
    danger: 'var(--status-danger)',
  }[status] || 'var(--border-active)';

  return (
    <span style={{
      display: 'inline-flex',
      alignItems: 'baseline',
      gap: 3,
      background: 'var(--bg-tertiary)',
      border: '1px solid var(--border-subtle)',
      borderLeft: `2px solid ${borderColor}`,
      padding: '1px 7px 1px 6px',
      fontFamily: "'JetBrains Mono', monospace",
      fontSize: '0.85em',
      verticalAlign: 'middle',
      margin: '0 2px',
      lineHeight: 1.4,
    }}>
      <span style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{value}</span>
      {unit && (
        <span style={{ color: 'var(--text-tertiary)', fontSize: '0.82em' }}>{unit}</span>
      )}
    </span>
  );
}

// Parse text chunks: return array of {type:'text'|'chip', ...}
function parseChunks(text) {
  // Patterns to detect (in priority order)
  // 1. "X min" or "X minutes" — wait times
  // 2. "X/100" — scores (HES etc.)
  // 3. "$X,XXX" or "$X.X" — dollar values
  // 4. "X%" — percentages (when standalone)
  const pattern = /(\$)([\d,]+\.?\d*)|([\d]+\.?\d*)\s*(min(?:utes?)?)\b|([\d]+\.?\d*)\s*\/\s*100\b|([\d]+\.?\d*)%(?=\s|$|[,.])/g;

  const chunks = [];
  let lastIdx = 0;
  let match;

  while ((match = pattern.exec(text)) !== null) {
    // Push preceding text
    if (match.index > lastIdx) {
      chunks.push({ type: 'text', content: text.slice(lastIdx, match.index) });
    }

    if (match[1] === '$') {
      // Dollar value
      const raw = match[2];
      const val = parseFloat(raw.replace(/,/g, ''));
      chunks.push({ type: 'chip', value: '$' + raw, unit: '', status: val > 100000 ? 'danger' : val > 20000 ? 'warn' : null });
    } else if (match[4]) {
      // Wait time in minutes
      const val = parseFloat(match[3]);
      chunks.push({
        type: 'chip',
        value: match[3],
        unit: 'min',
        status: val >= 30 ? 'danger' : val >= 15 ? 'warn' : 'safe',
      });
    } else if (match[5] !== undefined) {
      // Score /100
      const val = parseFloat(match[5]);
      chunks.push({
        type: 'chip',
        value: match[5],
        unit: '/100',
        status: val >= 80 ? 'safe' : val >= 60 ? null : val >= 40 ? 'warn' : 'danger',
      });
    } else if (match[6] !== undefined) {
      // Percentage
      const val = parseFloat(match[6]);
      chunks.push({
        type: 'chip',
        value: match[6],
        unit: '%',
        status: val >= 90 ? 'danger' : val >= 70 ? 'warn' : null,
      });
    }

    lastIdx = match.index + match[0].length;
  }

  if (lastIdx < text.length) {
    chunks.push({ type: 'text', content: text.slice(lastIdx) });
  }

  return chunks;
}

// ── Inline text renderer (risk levels + data chips) ────────────────────────────
function processInline(text) {
  // First pass: risk levels
  const riskPattern = /(LOW|MODERATE|ELEVATED|HIGH|CRITICAL)/g;
  const riskParts = [];
  let lastIdx = 0;
  let match;

  while ((match = riskPattern.exec(text)) !== null) {
    if (match.index > lastIdx) {
      riskParts.push({ type: 'text', content: text.slice(lastIdx, match.index) });
    }
    riskParts.push({ type: 'risk', level: match[1] });
    lastIdx = match.index + match[0].length;
  }
  if (lastIdx < text.length) {
    riskParts.push({ type: 'text', content: text.slice(lastIdx) });
  }

  // Second pass: data chips within text segments
  const elements = [];
  riskParts.forEach((part, pi) => {
    if (part.type === 'risk') {
      const color = {
        LOW: 'var(--status-safe)', MODERATE: 'var(--status-safe)',
        ELEVATED: 'var(--status-warn)', HIGH: 'var(--status-danger)',
        CRITICAL: 'var(--status-danger)',
      }[part.level] || 'var(--text-secondary)';
      elements.push(
        <span key={`r${pi}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <span className="status-dot" style={{ background: color }} />
          <span style={{ color }}>{part.level}</span>
        </span>
      );
    } else {
      // Parse data chips from text segment
      const chunks = parseChunks(part.content);
      chunks.forEach((chunk, ci) => {
        if (chunk.type === 'chip') {
          elements.push(
            <DataChip key={`c${pi}-${ci}`} value={chunk.value} unit={chunk.unit} status={chunk.status} />
          );
        } else {
          elements.push(<span key={`t${pi}-${ci}`}>{chunk.content}</span>);
        }
      });
    }
  });

  return elements.length > 0 ? elements : text;
}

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
        background: 'var(--accent)',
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
            alignItems: 'center',
            justifyContent: 'center',
          }}>
            <div style={{
              fontFamily: "'Instrument Serif', serif",
              fontSize: 32,
              color: 'var(--text-tertiary)',
              letterSpacing: '0.04em',
              opacity: 0.6,
            }}>
              METIS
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

      {/* Example prompts — whispered above input bar, only when empty */}
      {isEmpty && (
        <div style={{
          padding: '8px 16px 6px',
          borderTop: '1px solid var(--border-subtle)',
          flexShrink: 0,
        }}>
          <div className="label" style={{ marginBottom: 6, fontSize: 9, opacity: 0.7, letterSpacing: '0.12em' }}>
            TRY ASKING
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {EXAMPLE_PROMPTS.map((prompt, i) => (
              <button
                key={i}
                onClick={() => handlePromptClick(prompt)}
                style={{
                  background: 'none',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-tertiary)',
                  padding: '6px 12px',
                  fontSize: 11,
                  fontFamily: "'JetBrains Mono', monospace",
                  cursor: 'pointer',
                  textAlign: 'left',
                  transition: 'all 200ms ease',
                }}
                onMouseEnter={e => {
                  e.currentTarget.style.background = 'var(--bg-hover)';
                  e.currentTarget.style.borderColor = 'var(--border-active)';
                  e.currentTarget.style.color = 'var(--text-secondary)';
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.background = 'none';
                  e.currentTarget.style.borderColor = 'var(--border-subtle)';
                  e.currentTarget.style.color = 'var(--text-tertiary)';
                }}
              >
                {prompt}
              </button>
            ))}
          </div>
        </div>
      )}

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
