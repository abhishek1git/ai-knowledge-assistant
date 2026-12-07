import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import CopyButton from './CopyButton.jsx';
import Chat from './Chat.jsx';

export default function AssistantPanel() {
  const { token, organization } = useAuth();
  const [a, setA] = useState(null);
  const [tab, setTab] = useState('iframe');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { api.assistant(token).then(setA).catch((e) => setError(e.message)); }, [token]);

  async function regenerate() {
    if (!window.confirm('Generate a new assistant URL? The current URL and every page that embeds it will stop working immediately.')) return;
    setBusy(true);
    try { setA(await api.regenerate(token)); } catch (e) { setError(e.message); } finally { setBusy(false); }
  }

  if (error && !a) return <p className="error">{error}</p>;
  if (!a) return <p className="muted">Loading…</p>;
  const embed = a.embed[tab];

  return (
    <div className="two-col">
      <div className="stack">
        <header className="page-head">
          <h1>Assistant</h1>
          <p className="muted">Anyone with this link can ask questions without signing in. They cannot see your documents or this dashboard.</p>
        </header>

        <section className="panel">
          <h2>Assistant URL</h2>
          <div className="row"><code className="code-line">{a.url}</code></div>
          <div className="row">
            <CopyButton text={a.url} label="Copy URL" />
            <a className="btn small" href={a.url} target="_blank" rel="noreferrer">Open</a>
            <button className="btn small danger" onClick={regenerate} disabled={busy}>{busy ? 'Generating…' : 'Generate new URL'}</button>
          </div>
        </section>

        <section className="panel">
          <h2>Embed on your website</h2>
          <div className="tabs" role="tablist">
            <button role="tab" aria-selected={tab === 'iframe'} onClick={() => setTab('iframe')}>Inline (iframe)</button>
            <button role="tab" aria-selected={tab === 'script'} onClick={() => setTab('script')}>Floating button (script)</button>
          </div>
          <pre className="code">{embed}</pre>
          <CopyButton text={embed} label="Copy embed code" />
        </section>
        {error && <p className="error" role="alert">{error}</p>}
      </div>

      <section className="preview">
        <h2>Try it</h2>
        <div className="preview-frame"><Chat assistantToken={a.token} organizationName={organization?.name} /></div>
      </section>
    </div>
  );
}
