import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AuthLayout from '../components/layout/AuthLayout';
import { useAuth } from '../context/AuthContext';
import api, { errMsg } from '../api/axios';
import { Spinner } from '../components/common/Spinner';

export default function Register() {
  const { register } = useAuth();
  const nav = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'student', teacherCode: '' });
  const [codeRequired, setCodeRequired] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  useEffect(() => { api.get('/auth/config').then((r) => setCodeRequired(r.data.teacherCodeRequired)).catch(() => {}); }, []);

  const submit = async (e) => {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      const u = await register(form);
      nav(u.role === 'teacher' ? '/teacher' : '/student', { replace: true });
    } catch (err) { setError(errMsg(err)); } finally { setBusy(false); }
  };

  return (
    <AuthLayout>
      <h2>Create your account</h2>
      <p className="muted" style={{ marginBottom: 20 }}>It takes less than a minute.</p>
      <form className="stack" onSubmit={submit}>
        {error && <div className="alert error" role="alert">{error}</div>}
        <div className="seg" role="group" aria-label="I am a">
          <button type="button" className={form.role === 'student' ? 'on' : ''} onClick={() => setForm({ ...form, role: 'student' })}>I'm a student</button>
          <button type="button" className={form.role === 'teacher' ? 'on' : ''} onClick={() => setForm({ ...form, role: 'teacher' })}>I'm a teacher</button>
        </div>
        <div className="field"><label htmlFor="name">Full name</label><input id="name" className="input" required minLength={2} autoComplete="name" value={form.name} onChange={set('name')} /></div>
        <div className="field"><label htmlFor="email">Email</label><input id="email" className="input" type="email" required autoComplete="email" value={form.email} onChange={set('email')} /></div>
        <div className="field"><label htmlFor="pw">Password</label><input id="pw" className="input" type="password" required minLength={6} autoComplete="new-password" value={form.password} onChange={set('password')} /><span className="hint">At least 6 characters</span></div>
        {form.role === 'teacher' && codeRequired && (
          <div className="field"><label htmlFor="tc">Teacher sign-up code</label><input id="tc" className="input" required value={form.teacherCode} onChange={set('teacherCode')} /><span className="hint">Ask your school admin for this code</span></div>
        )}
        <button className="btn btn-primary btn-lg btn-block" disabled={busy}>{busy ? <Spinner /> : 'Create account'}</button>
      </form>
      <p className="auth-foot">Already registered? <Link to="/login">Log in</Link></p>
    </AuthLayout>
  );
}
