import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';

const LABEL = { direct_info: 'Direct information', policy: 'Policy', procedural: 'Procedural', multi_condition: 'Multi-condition decision', comparison: 'Comparison', chitchat: 'Greeting' };

export default function UsagePanel() {
  const { token } = useAuth();
  const [u, setU] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api.usage(token).then(setU).catch((e) => setError(e.message)); }, [token]);

  if (error) return <p className="error">{error}</p>;
  if (!u) return <p className="muted">Loading…</p>;
  const t = u.totals;

  return (
    <div className="stack">
      <header className="page-head"><h1>Usage</h1><p className="muted">How visitors are using your assistant.</p></header>
      <div className="stats">
        <Stat n={t.asked} label="Questions asked" />
        <Stat n={t.answered} label="Answered" />
        <Stat n={t.unableToAnswer} label="Needs human review" hint="Not found in your documents" tone={t.unableToAnswer ? 'warn' : ''} />
        <Stat n={u.pipeline.structuredDecisionsRun} label="Structured decisions run" hint="Handled by decision models" />
      </div>

      <section className="panel">
        <h2>Question types</h2>
        {u.byType.length === 0 ? <p className="empty">No questions yet.</p> : (
          <ul className="bars">
            {u.byType.map((r) => (
              <li key={r.type}><span>{LABEL[r.type] || r.type}</span><span className="bar"><i style={{ width: `${(r.n / t.asked) * 100}%` }} /></span><b>{r.n}</b></li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel">
        <h2>Recent questions</h2>
        {u.recent.length === 0 ? <p className="empty">Questions will appear here once visitors start asking.</p> : (
          <table className="table">
            <thead><tr><th>Question</th><th>Type</th><th>Result</th><th>When</th></tr></thead>
            <tbody>
              {u.recent.map((r, i) => (
                <tr key={i}>
                  <td>{r.question}</td>
                  <td>{LABEL[r.type] || '—'}</td>
                  <td><span className={`pill ${r.status}`}>{r.status === 'unable' ? 'needs review' : r.status}{r.verdict ? ` · ${r.verdict.replace('_', ' ')}` : ''}</span></td>
                  <td>{new Date(r.at).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

const Stat = ({ n, label, hint, tone = '' }) => (
  <div className={`stat ${tone}`}><b>{n}</b><span>{label}</span>{hint && <small className="muted">{hint}</small>}</div>
);
