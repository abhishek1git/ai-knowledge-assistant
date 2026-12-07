const KIND = { llm: 'Language model', system1: 'Decision model', db: 'Retrieval', app: 'Application' };
const RESULT = { pass: '✓', fail: '✗', unknown: '?' };
const VERDICT = {
  eligible: ['Eligible', 'ok'],
  not_eligible: ['Not eligible', 'bad'],
  undetermined: ['Need more information', 'warn'],
};

/** Shows the architecture/data flow for one answer: which component did what. No model reasoning text. */
export default function TraceView({ decisions, meta }) {
  const steps = meta?.trace || [];
  return (
    <div className="trace">
      {decisions && (
        <section>
          <h4>Decisions <span className={`pill ${VERDICT[decisions.verdict]?.[1] || ''}`}>{VERDICT[decisions.verdict]?.[0] || decisions.verdict}</span></h4>
          <ul className="conds">
            {decisions.conditions.map((c, i) => (
              <li key={i} className={c.status}>
                <span className="mark" aria-label={c.status}>{RESULT[c.status]}</span>
                <span>{c.label}</span>
                <small>{c.status === 'unknown' ? c.reason : `you: ${String(c.actual)}  ${c.operator} ${JSON.stringify(c.expected)}`}</small>
              </li>
            ))}
          </ul>
          {decisions.category.map((c, i) => (
            <p key={i} className="small"><b>{c.label}:</b> {c.selected ?? (c.status === 'undetermined' ? 'cannot be determined yet' : 'none applies')}</p>
          ))}
          {decisions.policySupport !== null && <p className="small"><b>Policy support score:</b> {Math.round(decisions.policySupport * 100)}%</p>}
        </section>
      )}
      <section>
        <h4>How this was answered <span className="muted small">{meta?.latencyMs} ms</span></h4>
        <ol className="steps">
          {steps.map((s, i) => (
            <li key={i} className={`${s.kind} ${s.status}`}>
              <span className="kind">{KIND[s.kind]}</span>
              <span>{s.name}{s.detail ? <small> {s.detail}</small> : null}</span>
              <span className="ms">{s.ms ? `${s.ms} ms` : ''}</span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
