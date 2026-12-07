import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';

export default function AuthPage({ mode }) {
  const isRegister = mode === 'register';
  const { signIn } = useAuth();
  const [form, setForm] = useState({ organizationName: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      signIn(isRegister ? await api.register(form) : await api.login({ email: form.email, password: form.password }));
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <main className="auth">
      <section className="auth-pitch">
        <h1>Answers your team can stand behind.</h1>
        <p>Upload your policies as PDFs. Visitors ask questions in plain language. Every answer cites the document and page it came from, and rule-based questions like “am I eligible?” are decided by structured models, not guessed by a chatbot.</p>
      </section>
      <form className="auth-card" onSubmit={submit} noValidate>
        <h2>{isRegister ? 'Create your organization' : 'Sign in'}</h2>
        {isRegister && (
          <label>Organization name
            <input value={form.organizationName} onChange={set('organizationName')} autoComplete="organization" required />
          </label>
        )}
        <label>Email
          <input type="email" value={form.email} onChange={set('email')} autoComplete="email" required />
        </label>
        <label>Password
          <input type="password" value={form.password} onChange={set('password')} autoComplete={isRegister ? 'new-password' : 'current-password'} minLength={8} required />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn primary" disabled={busy}>{busy ? 'Please wait…' : isRegister ? 'Create account' : 'Sign in'}</button>
        <p className="muted small">
          {isRegister ? <>Already registered? <Link to="/login">Sign in</Link></> : <>New here? <Link to="/register">Create an organization</Link></>}
        </p>
      </form>
    </main>
  );
}
