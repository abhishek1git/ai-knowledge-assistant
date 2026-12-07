import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth.jsx';

export default function DashboardPage() {
  const { organization, email, signOut } = useAuth();
  const navigate = useNavigate();
  return (
    <div className="shell">
      <aside className="side">
        <div className="brand">Knowledge Assistant</div>
        <nav aria-label="Dashboard">
          <NavLink to="knowledge">Knowledge base</NavLink>
          <NavLink to="assistant">Assistant</NavLink>
          <NavLink to="usage">Usage</NavLink>
        </nav>
        <div className="account">
          <strong>{organization?.name}</strong>
          <span className="muted small">{email}</span>
          <button className="btn ghost" onClick={() => { signOut(); navigate('/login'); }}>Sign out</button>
        </div>
      </aside>
      <main className="main"><Outlet /></main>
    </div>
  );
}
