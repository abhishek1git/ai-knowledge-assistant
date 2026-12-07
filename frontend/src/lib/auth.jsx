import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from './api.js';

const AuthContext = createContext(null);
const KEY = 'kb_admin_session';

export function AuthProvider({ children }) {
  const [session, setSession] = useState(() => {
    try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; }
  });
  const [checking, setChecking] = useState(Boolean(session));

  const save = useCallback((s) => {
    if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY);
    setSession(s);
  }, []);

  // Validate a stored session once on load.
  useEffect(() => {
    if (!session) return;
    api.me(session.token).then(() => setChecking(false)).catch(() => { save(null); setChecking(false); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const value = useMemo(() => ({
    token: session?.token,
    organization: session?.organization,
    email: session?.user?.email,
    checking,
    signIn: (res) => save({ token: res.token, organization: res.organization, user: res.user }),
    signOut: () => save(null),
  }), [session, checking, save]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
