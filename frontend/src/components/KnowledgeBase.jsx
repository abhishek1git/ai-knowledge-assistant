import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';

const mb = (n) => `${(n / 1024 / 1024).toFixed(n < 1024 * 1024 ? 2 : 1)} MB`;

export default function KnowledgeBase() {
  const { token } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [uploads, setUploads] = useState([]); // [{name, state:'uploading'|'error', message}]
  const [drag, setDrag] = useState(false);
  const input = useRef(null);

  const load = useCallback(() => api.documents(token).then(setData).catch((e) => setError(e.message)), [token]);
  useEffect(() => { load(); }, [load]);

  async function upload(files) {
    for (const file of files) {
      const id = `${file.name}-${Date.now()}`;
      const clientError =
        !/\.pdf$/i.test(file.name) ? 'Only .pdf files are accepted.' :
        file.size > data.limits.maxBytes ? `Larger than ${mb(data.limits.maxBytes)}. Upload a smaller file.` : null;
      if (clientError) { setUploads((u) => [...u, { id, name: file.name, state: 'error', message: clientError }]); continue; }
      setUploads((u) => [...u, { id, name: file.name, state: 'uploading' }]);
      try {
        await api.upload(token, file);
        setUploads((u) => u.filter((x) => x.id !== id));
        await load();
      } catch (err) {
        setUploads((u) => u.map((x) => (x.id === id ? { ...x, state: 'error', message: err.message } : x)));
      }
    }
  }

  async function remove(doc) {
    if (!window.confirm(`Delete “${doc.name}”? The assistant will stop using it immediately.`)) return;
    try { await api.deleteDocument(token, doc.id); await load(); } catch (e) { setError(e.message); }
  }

  if (error && !data) return <p className="error">{error}</p>;
  if (!data) return <p className="muted">Loading documents…</p>;
  const { documents, limits } = data;
  const full = documents.length >= limits.maxDocuments;

  return (
    <div className="stack">
      <header className="page-head">
        <h1>Knowledge base</h1>
        <p className="muted">The assistant answers only from these documents.</p>
      </header>

      <div className="meter" aria-label={`${documents.length} of ${limits.maxDocuments} documents used`}>
        <div className="meter-bar"><span style={{ width: `${(documents.length / limits.maxDocuments) * 100}%` }} /></div>
        <span>{documents.length} of {limits.maxDocuments} documents</span>
        <span className="muted">Up to {limits.maxPages} pages and {mb(limits.maxBytes)} each</span>
      </div>

      <div
        className={`drop ${drag ? 'over' : ''} ${full ? 'disabled' : ''}`}
        onDragOver={(e) => { e.preventDefault(); if (!full) setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); if (!full) upload([...e.dataTransfer.files]); }}
      >
        <p>{full ? 'Document limit reached. Delete a document to upload another.' : 'Drop PDFs here'}</p>
        <button className="btn primary" disabled={full} onClick={() => input.current.click()}>Choose PDFs</button>
        <input ref={input} type="file" accept="application/pdf,.pdf" multiple hidden onChange={(e) => { upload([...e.target.files]); e.target.value = ''; }} />
      </div>

      {uploads.map((u) => (
        <p key={u.id} className={u.state === 'error' ? 'error' : 'muted'} role={u.state === 'error' ? 'alert' : 'status'}>
          <strong>{u.name}</strong> {u.state === 'uploading' ? 'Reading and indexing…' : u.message}
          {u.state === 'error' && <button className="link" onClick={() => setUploads((x) => x.filter((i) => i.id !== u.id))}>Dismiss</button>}
        </p>
      ))}
      {error && <p className="error" role="alert">{error}</p>}

      {documents.length === 0 ? (
        <p className="empty">No documents yet. Upload your first PDF and the assistant can start answering.</p>
      ) : (
        <table className="table">
          <thead><tr><th>Document</th><th>Pages</th><th>Size</th><th>Indexed passages</th><th>Added</th><th /></tr></thead>
          <tbody>
            {documents.map((d) => (
              <tr key={d.id}>
                <td><button className="link" onClick={() => api.downloadDocument(token, d).catch((e) => setError(e.message))}>{d.name}</button></td>
                <td>{d.pageCount}</td>
                <td>{mb(d.sizeBytes)}</td>
                <td>{d.chunkCount}</td>
                <td>{new Date(d.createdAt).toLocaleDateString()}</td>
                <td className="right"><button className="btn small danger" onClick={() => remove(d)}>Delete</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
