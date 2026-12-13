import { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import AuthLayout from '../components/layout/AuthLayout';
import { useAuth } from '../context/AuthContext';
import { errMsg } from '../api/axios';
import { Spinner } from '../components/common/Spinner';

export default function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      const u = await login(form.email, form.password);
      nav(loc.state?.from || (u.role === 'teacher' ? '/teacher' : '/student'), { replace: true });
    } catch (err) { setError(errMsg(err)); } finally { setBusy(false); }
  };

  return (
    <AuthLayout>
      <h2>Welcome back</h2>
      <p className="muted" style={{ marginBottom: 22 }}>Log in to host or join a quiz.</p>
      <form className="stack" onSubmit={submit}>
        {error && <div className="alert error" role="alert">{error}</div>}
        <div className="field"><label htmlFor="email">Email</label><input id="email" className="input" type="email" autoComplete="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
        <div className="field"><label htmlFor="pw">Password</label><input id="pw" className="input" type="password" autoComplete="current-password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></div>
        <button className="btn btn-primary btn-lg btn-block" disabled={busy}>{busy ? <Spinner /> : 'Log in'}</button>
      </form>
      <p className="auth-foot">New to QuizBuzz? <Link to="/register">Create an account</Link></p>
    </AuthLayout>
  );
}
