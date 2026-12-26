import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Flame,
  Loader2,
  Plus,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import type { ChatMessage, GenieStatus, MenuItem, ToolExecutionStep } from '../types';
import { formatInr } from '../lib/api';

interface GenieViewProps {
  messages: ChatMessage[];
  isStreaming: boolean;
  genieStatus: GenieStatus | null;
  mcpTools: string[];
  onSendMessage: (text: string) => void;
  onConfirmAddDish: (item: MenuItem, appliedConstraints?: Record<string, unknown>) => void;
  onClearChat: () => void;
  userName?: string;
}

const SUGGESTED_PROMPTS = [
  "Order something spicy under ₹300 that arrives in 30 minutes, no peanuts, I'm vegetarian.",
  'Surprise me with something spicy.',
  'Find healthy vegetarian meals.',
  'Show meals under ₹200.',
  'I want something cheesy.',
  'Show my cart',
  'Track my recent order',
];

function formatSimpleMarkdown(text: string): string {
  return text;
}

function renderBoldAndItalic(line: string, keyPrefix: string) {
  const parts = line.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={`${keyPrefix}-${idx}`}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('*') && part.endsWith('*')) {
      return <em key={`${keyPrefix}-${idx}`}>{part.slice(1, -1)}</em>;
    }
    return <span key={`${keyPrefix}-${idx}`}>{part}</span>;
  });
}

function ToolStepAccordion({ step }: { step: ToolExecutionStep }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="tool-step-card">
      <button type="button" className="tool-step-head" onClick={() => setOpen((o) => !o)}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          {step.status === 'running' ? (
            <Loader2 size={14} className="spin" color="#FF6B35" />
          ) : step.status === 'error' ? (
            <AlertTriangle size={14} color="#C63928" />
          ) : (
            <CheckCircle2 size={14} color="#167A54" />
          )}
          <code style={{ fontWeight: 700, color: 'var(--text)', fontSize: '0.78rem' }}>{step.name}</code>
          <span
            style={{
              color: 'var(--text-soft)',
              fontSize: '0.74rem',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {step.status === 'running' ? 'Running MCP tool…' : step.summary || 'Done'}
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          {step.durationMs !== undefined && (
            <span style={{ fontSize: '0.71rem', color: 'var(--text-soft)', fontWeight: 600 }}>
              {step.durationMs} ms
            </span>
          )}
          {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        </div>
      </button>

      {open && (
        <div className="tool-step-body">
          <div style={{ marginBottom: 8 }}>
            <strong style={{ color: 'var(--orange)' }}>Arguments:</strong>
            <pre style={{ margin: '4px 0 0', whiteSpace: 'pre-wrap' }}>
              {JSON.stringify(step.args, null, 2)}
            </pre>
          </div>
          {step.data !== undefined && (
            <div>
              <strong style={{ color: 'var(--mint-safe)' }}>Output preview:</strong>
              <pre style={{ margin: '4px 0 0', whiteSpace: 'pre-wrap' }}>
                {JSON.stringify(step.data, null, 2).slice(0, 1200)}
                {JSON.stringify(step.data, null, 2).length > 1200 ? '\n… (truncated)' : ''}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function GenieView({
  messages,
  isStreaming,
  genieStatus,
  mcpTools,
  onSendMessage,
  onConfirmAddDish,
  onClearChat,
  userName,
}: GenieViewProps) {
  const [input, setInput] = useState('');
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isStreaming]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = input.trim();
    if (!cleaned || isStreaming) return;
    setInput('');
    onSendMessage(cleaned);
  };

  return (
    <div className="container genie-layout">
      <div className="genie-shell">
        <div className="genie-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div
              style={{
                width: 42,
                height: 42,
                borderRadius: 14,
                background: 'linear-gradient(135deg, #FF6B35, #FF9552)',
                display: 'grid',
                placeItems: 'center',
                color: '#fff',
                boxShadow: 'var(--shadow-orange)',
              }}
            >
              <Sparkles size={20} />
            </div>
            <div>
              <h2 style={{ fontSize: '1.15rem' }}>Genie AI Assistant</h2>
              <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 6 }}>
                <span
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: '50%',
                    background: '#167A54',
                    display: 'inline-block',
                  }}
                />
                {genieStatus
                  ? genieStatus.provider === 'local'
                    ? 'Local NLP Mode · Real MCP Streamable HTTP'
                    : `${genieStatus.provider.toUpperCase()} (${genieStatus.model}) · Real MCP`
                  : 'Connecting to Twiggy MCP Server…'}
              </span>
            </div>
          </div>

          <button
            className="btn-ghost"
            onClick={onClearChat}
            disabled={isStreaming || messages.length === 0}
            style={{ padding: '7px 12px', fontSize: '0.78rem' }}
          >
            <Trash2 size={14} /> New Chat
          </button>
        </div>

        <div className="genie-messages">
          {messages.length === 0 ? (
            <div style={{ margin: 'auto', textAlign: 'center', maxWidth: 520, padding: '32px 12px' }}>
              <div
                style={{
                  width: 64,
                  height: 64,
                  borderRadius: 22,
                  background: 'var(--orange-soft)',
                  color: 'var(--orange)',
                  display: 'grid',
                  placeItems: 'center',
                  margin: '0 auto 16px',
                }}
              >
                <Sparkles size={30} />
              </div>
              <h3 style={{ fontSize: '1.45rem', marginBottom: 8 }}>
                Hey {userName?.split(' ')[0] || 'foodie'}! What are you craving?
              </h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.92rem', marginBottom: 20 }}>
                Ask naturally with dietary needs, allergies, spice level, delivery time, or budget.
                Genie calls verified <strong>Twiggy MCP tools</strong> live and never adds or orders
                without your confirmation.
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
                {SUGGESTED_PROMPTS.slice(0, 5).map((p) => (
                  <button
                    key={p}
                    className="prompt-chip"
                    onClick={() => onSendMessage(p)}
                    disabled={isStreaming}
                  >
                    <Flame size={12} color="#FF6B35" />
                    {p.length > 46 ? `${p.slice(0, 44)}…` : p}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div key={msg.id} className={`msg-row ${msg.role}`}>
                {msg.role === 'assistant' && msg.toolSteps && msg.toolSteps.length > 0 && (
                  <div className="tool-steps">
                    <span
                      style={{
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        letterSpacing: '0.06em',
                        color: 'var(--text-soft)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        textTransform: 'uppercase',
                      }}
                    >
                      <Terminal size={12} /> MCP Tool Execution ({msg.toolSteps.length})
                    </span>
                    {msg.toolSteps.map((step) => (
                      <ToolStepAccordion key={step.id} step={step} />
                    ))}
                  </div>
                )}

                {(msg.content || msg.isStreaming || msg.error) && (
                  <div className="msg-bubble">
                    {msg.error ? (
                      <div style={{ color: 'var(--danger)', display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                        <AlertTriangle size={17} style={{ flexShrink: 0, marginTop: 2 }} />
                        <span>{msg.error}</span>
                      </div>
                    ) : msg.content ? (
                      <>
                        {formatSimpleMarkdown(msg.content)
                          .split('\n')
                          .map((line, idx) => (
                            <div key={idx} style={{ minHeight: line === '' ? 10 : 'auto' }}>
                              {renderBoldAndItalic(line, `${msg.id}-${idx}`)}
                            </div>
                          ))}
                        {msg.isStreaming && <span className="typing-cursor" />}
                      </>
                    ) : (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: 'var(--text-muted)' }}>
                        <Loader2 size={15} className="spin" color="#FF6B35" />
                        {msg.thinkingText || 'Thinking…'}
                      </span>
                    )}
                  </div>
                )}

                {msg.role === 'assistant' &&
                  msg.excludedUnsafeSummary &&
                  ((msg.excludedUnsafeSummary.containsExcludedAllergen?.length ?? 0) > 0 ||
                    (msg.excludedUnsafeSummary.unknownAllergenInfo?.length ?? 0) > 0) && (
                    <div className="safety-banner">
                      <ShieldCheck size={17} style={{ flexShrink: 0, marginTop: 1 }} />
                      <div>
                        <strong>Safety Shield Active:</strong> Excluded{' '}
                        {msg.excludedUnsafeSummary.containsExcludedAllergen?.length ?? 0} dish(es)
                        with restricted allergens and{' '}
                        {msg.excludedUnsafeSummary.unknownAllergenInfo?.length ?? 0} dish(es) with
                        unverified allergen labels.
                      </div>
                    </div>
                  )}

                {msg.role === 'assistant' && msg.recommendations && msg.recommendations.length > 0 && (
                  <div className="rec-strip" style={{ width: '100%' }}>
                    {msg.recommendations.map((item) => (
                      <div key={item.id} className="rec-card">
                        <img src={item.imageUrl} alt={item.name} />
                        <div className="rec-card-body">
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span className={`veg-dot ${item.isVegetarian ? '' : 'nonveg'}`} />
                            <strong style={{ fontSize: '0.88rem', lineHeight: 1.25 }}>{item.name}</strong>
                          </div>
                          <span style={{ fontSize: '0.73rem', color: 'var(--text-soft)', fontWeight: 600 }}>
                            {item.restaurant?.name} · <Clock size={10} style={{ display: 'inline' }} />{' '}
                            {item.restaurant?.deliveryTimeMinutes} min
                          </span>
                          <div className="pill-row">
                            <span className="pill spice">
                              <Flame size={10} /> {item.spiceLevel.replace('_', ' ')}
                            </span>
                            {item.allergenStatus === 'verified' ? (
                              <span className="pill safe">
                                <ShieldCheck size={10} /> Verified
                              </span>
                            ) : (
                              <span className="pill warn">
                                <ShieldAlert size={10} /> Unknown
                              </span>
                            )}
                          </div>
                          {item.matchReasons && item.matchReasons.length > 0 && (
                            <div style={{ fontSize: '0.71rem', color: 'var(--text-muted)', lineHeight: 1.4 }}>
                              {item.matchReasons.slice(0, 2).join(' · ')}
                            </div>
                          )}
                          <div
                            style={{
                              marginTop: 'auto',
                              paddingTop: 8,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 8,
                            }}
                          >
                            <strong style={{ fontFamily: 'var(--font-display)', fontSize: '1rem' }}>
                              {formatInr(item.priceInr)}
                            </strong>
                            <button
                              className="btn-primary"
                              disabled={isStreaming}
                              onClick={() => onConfirmAddDish(item, msg.appliedConstraints)}
                              style={{ padding: '7px 11px', fontSize: '0.74rem', borderRadius: 11, boxShadow: 'none' }}
                            >
                              <Plus size={13} /> Confirm Add
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
          <div ref={endRef} />
        </div>

        <form className="genie-composer" onSubmit={handleSubmit}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              background: 'var(--bg-subtle)',
              border: '1.5px solid var(--border-strong)',
              borderRadius: 18,
              padding: '6px 6px 6px 16px',
            }}
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder='Ask Genie: "Spicy veg under ₹300 in 30 min, no peanuts..."'
              disabled={isStreaming}
              style={{ flex: 1, border: 'none', outline: 'none', background: 'transparent', fontSize: '0.94rem', padding: '9px 0' }}
            />
            <button type="submit" className="btn-primary" disabled={isStreaming || !input.trim()} style={{ borderRadius: 14, padding: '10px 18px' }}>
              {isStreaming ? <Loader2 size={16} className="spin" /> : <Send size={16} />}
              <span>Send</span>
            </button>
          </div>
        </form>
      </div>

      <aside className="genie-side">
        <div className="side-panel">
          <h4 style={{ fontSize: '0.95rem', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 7 }}>
            <Sparkles size={15} color="#FF6B35" /> Try These Prompts
          </h4>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {SUGGESTED_PROMPTS.map((p) => (
              <button
                key={p}
                className="btn-ghost"
                disabled={isStreaming}
                onClick={() => onSendMessage(p)}
                style={{ justifyContent: 'flex-start', textAlign: 'left', fontSize: '0.78rem', padding: '9px 12px', lineHeight: 1.35 }}
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        <div className="side-panel">
          <h4 style={{ fontSize: '0.92rem', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 7 }}>
            <ShieldCheck size={15} color="#167A54" /> Safety Guarantees
          </h4>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: '0.78rem', color: 'var(--text-muted)', display: 'flex', flexDirection: 'column', gap: 6 }}>
            <li>Never recommends dishes containing excluded allergens.</li>
            <li>Unknown allergen info is treated as <strong>unsafe</strong>.</li>
            <li>Vegetarian status verified from live menu data.</li>
            <li>Cart updates &amp; orders require explicit confirmation.</li>
          </ul>
        </div>

        <div className="side-panel">
          <h4 style={{ fontSize: '0.9rem', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 7 }}>
            <Terminal size={14} color="#FF6B35" /> Connected MCP Tools
          </h4>
          {genieStatus?.provider === 'local' && (
            <p style={{ fontSize: '0.74rem', color: 'var(--text-soft)', marginBottom: 10 }}>
              Local NLP mode active (no LLM key set). Set <code>GEMINI_API_KEY</code> or{' '}
              <code>OPENAI_API_KEY</code> in <code>apps/commerce-api/.env</code> for full LLM reasoning.
            </p>
          )}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {(mcpTools.length
              ? mcpTools
              : ['search_menu_items', 'search_restaurants', 'get_item_details', 'get_cart', 'add_to_cart', 'place_order', 'get_order_status']
            ).map((tool) => (
              <code
                key={tool}
                style={{
                  fontSize: '0.67rem',
                  padding: '3px 7px',
                  borderRadius: 8,
                  background: 'var(--bg-subtle)',
                  border: '1px solid var(--border)',
                  color: 'var(--text-muted)',
                }}
              >
                {tool}
              </code>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}
