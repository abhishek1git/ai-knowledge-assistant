import { Fragment, useEffect, useRef, useState } from 'react';
import { api } from '../lib/api.js';
import TraceView from './TraceView.jsx';

const MAX = 500;

function Answer({ text, onCite }) {
  return (
    <p className="answer">
      {text.split(/(\[\d+\])/).map((part, i) => {
        const m = part.match(/^\[(\d+)\]$/);
        return m ? <button key={i} className="cite" onClick={() => onCite(Number(m[1]))} aria-label={`Source ${m[1]}`}>{m[1]}</button> : <Fragment key={i}>{part}</Fragment>;
      })}
    </p>
  );
}

export default function Chat({ assistantToken, organizationName, standalone = false }) {
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState({});      // message index -> trace visible
  const [focusRef, setFocusRef] = useState(null);
  const end = useRef(null);

  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [messages, busy]);

  async function send(e) {
    e?.preventDefault();
    const q = text.trim();
    if (!q) return setMessages((m) => [...m, { role: 'system', error: 'Type a question to get started.' }]);
    if (busy) return;
    setText('');
    setMessages((m) => [...m, { role: 'user', text: q }]);
    setBusy(true);
    try {
      const res = await api.ask(assistantToken, q);
      setMessages((m) => [...m, { role: 'assistant', ...res }]);
    } catch (err) {
      setMessages((m) => [...m, { role: 'system', error: err.message }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={`chat ${standalone ? 'standalone' : ''}`} aria-label={`${organizationName} assistant`}>
      <header className="chat-head"><strong>{organizationName}</strong><span className="muted small">Answers from official documents</span></header>
      <div className="log" aria-live="polite">
        {messages.length === 0 && (
          <div className="hello">
            <p>Ask about anything in {organizationName}’s documents.</p>
            <p className="muted small">Try a specific situation, like “I’m a 3rd-year student with a 3.6 GPA. Do I qualify?” and the assistant will check each rule.</p>
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`msg ${m.role}`}>
            {m.role === 'user' && <p>{m.text}</p>}
            {m.role === 'system' && <p className="error" role="alert">{m.error}</p>}
            {m.role === 'assistant' && (
              <>
                <Answer text={m.answer} onCite={(n) => setFocusRef(`${i}-${n}`)} />
                {m.status === 'unable' && <p className="note">Not found in the knowledge base. This question was flagged for human review.</p>}
                {m.references.length > 0 && (
                  <ul className="refs">
                    {m.references.map((r) => (
                      <li key={r.id} className={focusRef === `${i}-${r.id}` ? 'focus' : ''}>
                        <span className="chip" title={r.snippet}><b>{r.id}</b> {r.document} — Page {r.page}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {m.meta?.trace && (
                  <>
                    <button className="link small" onClick={() => setOpen((o) => ({ ...o, [i]: !o[i] }))} aria-expanded={Boolean(open[i])}>
                      {open[i] ? 'Hide details' : 'How was this answered?'}
                    </button>
                    {open[i] && <TraceView decisions={m.decisions} meta={m.meta} />}
                  </>
                )}
              </>
            )}
          </div>
        ))}
        {busy && <div className="msg assistant"><p className="muted typing">Checking the documents…</p></div>}
        <div ref={end} />
      </div>
      <form className="composer" onSubmit={send}>
        <textarea
          value={text}
          maxLength={MAX}
          rows={2}
          placeholder="Ask a question…"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) send(e); }}
          aria-label="Your question"
        />
        <button className="btn primary" disabled={busy}>Send</button>
      </form>
    </section>
  );
}
