import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api, { errMsg } from '../../api/axios';
import { Spinner } from '../../components/common/Spinner';

export default function JoinForm({ initial = '' }) {
  const nav = useNavigate();
  const [code, setCode] = useState(initial.toUpperCase());
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try { const r = await api.post('/competitions/join', { code }); nav(`/play/${r.data.competitionId}`); }
    catch (err) { setError(errMsg(err)); setBusy(false); }
  };
  return (
    <form className="stack" onSubmit={submit}>
      <label htmlFor="code" className="sr-only">Join code</label>
      <input id="code" className="input code-input" value={code} maxLength={8} autoComplete="off" autoCapitalize="characters" spellCheck="false" placeholder="CODE"
        onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} />
      {error && <div className="alert error" role="alert">{error}</div>}
      <button className="btn btn-primary btn-lg btn-block" disabled={busy || code.length < 4}>{busy ? <Spinner /> : 'Join game'}</button>
    </form>
  );
}
