import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Bot,
  ChevronRight,
  Minimize2,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { sendChatMessage } from '../lib/api.js';

const QUICK_ACTIONS = [
  { label: 'Heatwave scenario', message: 'Simulate a severe summer heatwave on Day 180 (+12°C thermal stress). Show me what happens to the dispatch and battery degradation.' },
  { label: 'Price spike', message: 'Simulate a high-volatility price spike scenario (3x spot price multiplier on Day 10). How does the SAC agent capture revenue?' },
  { label: 'Solar shortfall', message: 'Simulate a solar drought scenario with 90% solar generation collapse. How does the battery mitigate the shortfall?' },
  { label: 'SAC vs MILP', message: 'Compare the SAC RL policy performance against the HiGHS MILP benchmark on volatile days. How close is SAC to the theoretical ceiling?' },
  { label: 'Battery wear', message: 'Explain the Rainflow cycle counting and Wöhler S-N curve model. Why is shallow cycling so much cheaper than deep discharges?' },
  { label: 'About AMOGHA', message: 'Explain the overall AMOGHA system architecture, mathematical objectives, and dual-market arbitrage setup.' },
];

function renderInline(text, keyPrefix) {
  const pieces = String(text).split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return pieces.map((piece, index) => {
    const key = `${keyPrefix}-${index}`;
    if (piece.startsWith('**') && piece.endsWith('**')) return <strong key={key}>{piece.slice(2, -2)}</strong>;
    if (piece.startsWith('`') && piece.endsWith('`')) return <code key={key}>{piece.slice(1, -1)}</code>;
    return <Fragment key={key}>{piece}</Fragment>;
  });
}

function renderChatText(text) {
  const blocks = String(text || '').split(/\n\s*\n/).filter(Boolean);
  return blocks.map((block, blockIndex) => {
    const lines = block.split('\n');
    const key = `block-${blockIndex}`;
    const headingMatch = lines.length === 1 ? lines[0].match(/^(#{1,3})\s+(.+)$/) : null;
    if (headingMatch) {
      const Heading = headingMatch[1].length === 1 ? 'h3' : 'h4';
      return <Heading key={key}>{renderInline(headingMatch[2], key)}</Heading>;
    }

    if (lines.every((line) => /^\s*[-*•]\s+/.test(line))) {
      return (
        <ul key={key}>
          {lines.map((line, lineIndex) => <li key={`${key}-${lineIndex}`}>{renderInline(line.replace(/^\s*[-*•]\s+/, ''), `${key}-${lineIndex}`)}</li>)}
        </ul>
      );
    }
    if (lines.every((line) => /^\s*\d+\.\s+/.test(line))) {
      return (
        <ol key={key}>
          {lines.map((line, lineIndex) => <li key={`${key}-${lineIndex}`}>{renderInline(line.replace(/^\s*\d+\.\s+/, ''), `${key}-${lineIndex}`)}</li>)}
        </ol>
      );
    }

    return (
      <p key={key}>
        {lines.map((line, lineIndex) => (
          <Fragment key={`${key}-${lineIndex}`}>
            {lineIndex > 0 ? <br /> : null}
            {renderInline(line, `${key}-${lineIndex}`)}
          </Fragment>
        ))}
      </p>
    );
  });
}

function metric(value, digits = 2, suffix = '') {
  const number = Number(value);
  return Number.isFinite(number) ? `${number.toFixed(digits)}${suffix}` : 'n/a';
}

function MessageBubble({ message, onNavigate }) {
  if (message.role === 'system') return <p className="chat-system-message">{message.content}</p>;
  const isUser = message.role === 'user';
  const result = message.sim_result;
  const navigation = message.navigation;

  return (
    <article className={`chat-message chat-message--${isUser ? 'user' : 'assistant'}`}>
      {!isUser ? <span className="chat-message__avatar" aria-hidden="true"><Bot size={15} strokeWidth={1.8} /></span> : null}
      <div className="chat-message__body">
        <div className="chat-bubble">
          {isUser ? <p>{message.content}</p> : <div className="chat-rich-text">{renderChatText(message.content)}</div>}
        </div>

        {navigation?.tab ? (
          <button className="chat-jump" type="button" onClick={() => onNavigate(navigation.tab, navigation)}>
            <span>Open {navigation.tab_name || 'Mission Control'}{Number.isFinite(Number(navigation.day_idx)) ? ` · Day ${navigation.day_idx}` : ''}</span>
            <ArrowRight size={15} aria-hidden="true" />
          </button>
        ) : null}

        {result ? (
          <section className="chat-result" aria-label="Simulation result">
            <div className="chat-result__heading"><span>SIMULATION RESULT</span><strong>{result.scenario_name || (result.day_idx != null ? `Day ${result.day_idx}` : 'Returned metrics')}</strong></div>
            <dl className="chat-result__grid">
              <div><dt>Net profit</dt><dd>{metric(result.net_profit, 2, ' USD')}</dd></div>
              <div><dt>Spot revenue</dt><dd>{metric(result.spot_revenue, 2, ' USD')}</dd></div>
              <div><dt>Reserve revenue</dt><dd>{metric(result.reserve_revenue, 2, ' USD')}</dd></div>
              <div><dt>Degradation cost</dt><dd>{metric(result.degradation_cost, 2, ' USD')}</dd></div>
              <div><dt>Equivalent cycles</dt><dd>{metric(result.total_cycles, 3)}</dd></div>
              <div><dt>Ending SoC</dt><dd>{metric(Number(result.final_soc) * 100, 0, '%')}</dd></div>
            </dl>
          </section>
        ) : null}

        {message.tier ? <p className="chat-meta">{message.tier === 'error' ? 'Backend connection issue' : `${message.tier.replaceAll('_', ' ')}${message.model_used ? ` (${message.model_used})` : ''}`}{Number.isFinite(Number(message.latency)) ? ` · ${Math.round(Number(message.latency))} ms` : ''}</p> : null}
      </div>
    </article>
  );
}

function TypingIndicator() {
  return (
    <div className="chat-message chat-message--assistant" role="status" aria-label="AMOGHA is responding">
      <span className="chat-message__avatar" aria-hidden="true"><Bot size={15} strokeWidth={1.8} /></span>
      <div className="chat-bubble chat-typing" aria-hidden="true"><i /><i /><i /></div>
    </div>
  );
}

export default function AMOGHAChat({ telemetry = null }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showQuickActions, setShowQuickActions] = useState(true);
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      content: 'I’m AMOGHA’s grid and battery assistant. Ask about the dispatch model, forecasts, battery wear, or try a scenario.',
    },
  ]);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (isOpen) messagesEndRef.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [messages, isLoading, isOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const timeoutId = window.setTimeout(() => inputRef.current?.focus(), 120);
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timeoutId);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen]);

  const buildHistory = useCallback(() => messages
    .filter((message) => message.role !== 'system')
    .map(({ role, content }) => ({ role, content })), [messages]);

  const handleNavigate = useCallback((targetTab, navigationData) => {
    if (!targetTab) return;
    navigate(targetTab, { state: navigationData });
    window.dispatchEvent(new CustomEvent('amogha:simulate', { detail: navigationData }));
    setIsOpen(false);
  }, [navigate]);

  const sendMessage = useCallback(async (text) => {
    const messageText = (text || input).trim();
    if (!messageText || isLoading) return;

    setInput('');
    setShowQuickActions(false);
    setMessages((previous) => [...previous, { role: 'user', content: messageText }]);
    setIsLoading(true);

    try {
      const data = await sendChatMessage(messageText, buildHistory(), telemetry || null);
      if (data.navigation?.tab) handleNavigate(data.navigation.tab, data.navigation);
      setMessages((previous) => [...previous, {
        role: 'assistant',
        content: data.reply || 'AMOGHA returned no text for this request.',
        tier: data.tier_used,
        model_used: data.model_used,
        latency: data.latency_ms,
        sim_result: data.sim_result,
        navigation: data.navigation,
      }]);
    } catch (error) {
      setMessages((previous) => [...previous, {
        role: 'assistant',
        content: error.message || 'I couldn’t reach the AMOGHA service. Check that the local backend is running, then try again.',
        tier: 'error',
      }]);
    } finally {
      setIsLoading(false);
    }
  }, [input, isLoading, buildHistory, telemetry, handleNavigate]);

  const onKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      sendMessage();
    }
  };

  const clearConversation = () => {
    setMessages([{ role: 'assistant', content: 'Conversation cleared. What would you like to explore?' }]);
    setShowQuickActions(true);
  };

  if (location.pathname === '/') return null;

  return (
    <>
      {isOpen ? (
        <section className="chat-panel" id="amogha-chat-panel" aria-label="AMOGHA assistant">
          <header className="chat-panel__header">
            <span className="chat-panel__brand-icon" aria-hidden="true"><Bot size={20} strokeWidth={1.6} /></span>
            <div className="chat-panel__identity">
              <strong>AMOGHA Intelligence</strong>
              <span>{telemetry ? 'Console context attached' : 'No simulation context yet'}</span>
            </div>
            <div className="chat-panel__actions">
              <button type="button" className="chat-icon-button" onClick={clearConversation} aria-label="Clear conversation" title="Clear conversation"><Trash2 size={16} /></button>
              <button type="button" className="chat-icon-button" onClick={() => setIsOpen(false)} aria-label="Minimize assistant" title="Minimize"><Minimize2 size={16} /></button>
            </div>
          </header>

          <div className="chat-panel__intro"><Sparkles size={15} /><span>Ask about a decision, or start with a scenario.</span></div>
          <div className="chat-messages" role="log" aria-live="polite" aria-relevant="additions text">
            {messages.map((message, index) => <MessageBubble key={`${message.role}-${index}`} message={message} onNavigate={handleNavigate} />)}
            {isLoading ? <TypingIndicator /> : null}
            <div ref={messagesEndRef} />
          </div>

          {showQuickActions && messages.length <= 1 ? (
            <div className="chat-quick-actions">
              <div className="chat-quick-actions__label">QUICK START</div>
              <div className="chat-quick-actions__list">
                {QUICK_ACTIONS.map((action) => (
                  <button key={action.label} type="button" className="chat-quick-action" onClick={() => sendMessage(action.message)} disabled={isLoading}>
                    <span>{action.label}</span><ChevronRight size={14} aria-hidden="true" />
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <form className="chat-composer" onSubmit={(event) => { event.preventDefault(); sendMessage(); }}>
            <label className="visually-hidden" htmlFor="amogha-chat-input">Message AMOGHA</label>
            <textarea
              id="amogha-chat-input"
              ref={inputRef}
              value={input}
              onChange={(event) => {
                setInput(event.target.value);
                event.target.style.height = 'auto';
                event.target.style.height = `${Math.min(event.target.scrollHeight, 104)}px`;
              }}
              onKeyDown={onKeyDown}
              placeholder="Ask about forecasts, dispatch, or battery wear…"
              rows={1}
              disabled={isLoading}
            />
            <button className="chat-send" type="submit" aria-label="Send message" disabled={isLoading || !input.trim()}><Send size={16} /></button>
          </form>
          <p className="chat-panel__footnote">AI responses can be wrong. Verify outputs against the simulation.</p>
        </section>
      ) : null}

      <button
        className={`chat-launcher ${isOpen ? 'is-open' : ''}`}
        type="button"
        aria-expanded={isOpen}
        aria-controls="amogha-chat-panel"
        aria-label={isOpen ? 'Close AMOGHA assistant' : 'Open AMOGHA assistant'}
        onClick={() => setIsOpen((open) => !open)}
      >
        {isOpen ? <X size={18} /> : <Bot size={18} />}
        <span>{isOpen ? 'Close assistant' : 'Ask AMOGHA'}</span>
      </button>
    </>
  );
}
