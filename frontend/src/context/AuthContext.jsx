import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import api, { TOKEN_KEY } from '../api/axios';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(!!localStorage.getItem(TOKEN_KEY));

  useEffect(() => {
    if (!localStorage.getItem(TOKEN_KEY)) return;
    api.get('/auth/me').then((r) => setUser(r.data.user)).catch(() => localStorage.removeItem(TOKEN_KEY)).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const out = () => setUser(null);
    window.addEventListener('qb:logout', out);
    return () => window.removeEventListener('qb:logout', out);
  }, []);

  const finish = useCallback((data) => { localStorage.setItem(TOKEN_KEY, data.token); setUser(data.user); return data.user; }, []);
  const login = useCallback(async (email, password) => finish((await api.post('/auth/login', { email, password })).data), [finish]);
  const register = useCallback(async (form) => finish((await api.post('/auth/register', form)).data), [finish]);
  const logout = useCallback(async () => {
    try { await api.post('/auth/logout'); } catch { /* token is dropped locally either way */ }
    localStorage.removeItem(TOKEN_KEY);
    setUser(null);
  }, []);

  const value = useMemo(() => ({ user, loading, login, register, logout }), [user, loading, login, register, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
