import { Navigate, Route, Routes } from 'react-router-dom';
import AuthPage from './pages/AuthPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import AssistantPage from './pages/AssistantPage.jsx';
import KnowledgeBase from './components/KnowledgeBase.jsx';
import AssistantPanel from './components/AssistantPanel.jsx';
import UsagePanel from './components/UsagePanel.jsx';
import { useAuth } from './lib/auth.jsx';

function Protected({ children }) {
  const { token, checking } = useAuth();
  if (checking) return <p className="center-note">Loading…</p>;
  return token ? children : <Navigate to="/login" replace />;
}

export default function App() {
  const { token } = useAuth();
  return (
    <Routes>
      {/* Public: embeddable assistant, no login. Uses only the assistant token. */}
      <Route path="/assistant/:assistantToken" element={<AssistantPage />} />

      <Route path="/login" element={token ? <Navigate to="/dashboard" replace /> : <AuthPage mode="login" />} />
      <Route path="/register" element={token ? <Navigate to="/dashboard" replace /> : <AuthPage mode="register" />} />

      <Route path="/dashboard" element={<Protected><DashboardPage /></Protected>}>
        <Route index element={<Navigate to="knowledge" replace />} />
        <Route path="knowledge" element={<KnowledgeBase />} />
        <Route path="assistant" element={<AssistantPanel />} />
        <Route path="usage" element={<UsagePanel />} />
      </Route>

      <Route path="*" element={<Navigate to={token ? '/dashboard' : '/login'} replace />} />
    </Routes>
  );
}
