import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Check, Lock, Wifi, X, Zap } from 'lucide-react';
import useCompetition from '../../hooks/useCompetition';
import TimerRing, { useCountdown } from '../../components/common/TimerRing';
import OptionGrid from '../../components/competition/OptionGrid';
import Leaderboard, { Podium } from '../../components/leaderboard/Leaderboard';
import Confetti from '../../components/common/Confetti';
import Avatar from '../../components/common/Avatar';
import { PageLoading, Spinner } from '../../components/common/Spinner';
import { useAuth } from '../../context/AuthContext';
import { ordinal } from '../../utils/format';

export default function Play() {
  const { id } = useParams();
  const { user } = useAuth();
  const c = useCompetition(id, 'student');
  const [pick, setPick] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const startIn = useCountdown(c.phase === 'starting' ? c.startsAt : 0, c.now);
  const nextIn = useCountdown(c.phase === 'closed' ? c.closed?.nextAt : 0, c.now);
  const qIndex = c.question?.index;

  useEffect(() => { setPick(null); setMsg(''); setBusy(false); }, [qIndex]);

  const lockIn = async () => {
    if (pick === null || busy || c.answered) return;
    setBusy(true); setMsg('');
    const r = await c.submit(pick);
    if (r.status !== 'accepted') setMsg(r.message || r.error || 'Your answer was not accepted');
    setBusy(false);
  };

  // Keyboard: 1-6 choose, Enter locks in
  useEffect(() => {
    if (c.phase !== 'open' || c.answered) return undefined;
    const k = (e) => {
      const n = Number(e.key);
      if (n >= 1 && n <= (c.question?.options.length || 0)) setPick(n - 1);
      if (e.key === 'Enter') lockIn();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  if (c.loading) return <PageLoading />;
  if (c.error) return <div className="card empty"><h3>Cannot join this game</h3><p>{c.error}</p><Link className="btn btn-dark" to="/student">Back home</Link></div>;

  const banner = !c.connected && <div className="conn-banner" role="alert">Connection lost. Reconnecting…</div>;
  const me = c.me || {};

  if (c.status === 'cancelled') return <div className="stage full"><div className="big-center"><h1>This game was cancelled</h1><p style={{ color: '#c9c6ee' }}>Your teacher ended it before it finished.</p><div><Link className="btn btn-primary" to="/student">Back home</Link></div></div></div>;

  if (c.status === 'completed') {
    const f = c.final;
    const rank = f?.rank || me.rank;
    return (
      <div className="stage full">
        {banner}
        {rank > 0 && rank <= 3 && <Confetti />}
        <div className="big-center" style={{ position: 'relative' }}>
          <p style={{ color: '#c9c6ee', fontWeight: 700 }}>{c.title} · final result</p>
          {rank ? <><div className="countdown-num" style={{ fontSize: 'clamp(5rem,16vw,9rem)' }}>{ordinal(rank)}</div>
            <div className="stats-line"><span className="status-pill"><b>{f?.score ?? me.score}</b> points</span>{f && <span className="status-pill"><b>{f.correct}/{f.total}</b> correct</span>}</div></> : <h1>Game over</h1>}
          <Podium rows={c.leaderboard} />
          <div style={{ maxWidth: 440, margin: '0 auto', width: '100%' }}><Leaderboard rows={c.leaderboard.slice(0, 5)} meId={String(user.id)} dark /></div>
          <div className="row" style={{ justifyContent: 'center' }}>
            <Link className="btn btn-primary" to={`/student/results/${id}`}>Review my answers</Link>
            <Link className="btn btn-ghost" style={{ color: '#fff', borderColor: 'rgba(255,255,255,.25)' }} to="/student">Home</Link>
          </div>
        </div>
      </div>
    );
  }

  if (c.status === 'waiting') {
    return (
      <div className="stage full">
        {banner}
        <div className="stage-top"><span className="status-pill"><Wifi size={15} /> Connected</span><span className="status-pill">Code <b>{c.joinCode}</b></span></div>
        <div className="big-center">
          <div className="bob" style={{ justifySelf: 'center' }}><Avatar name={user.name} size="lg" /></div>
          <h1>You're in, {user.name.split(' ')[0]}!</h1>
          <p style={{ color: '#c9c6ee', fontSize: '1.1rem' }}>{c.title}<br />Waiting for your teacher to start…</p>
          <div className="stats-line"><span className="status-pill"><b>{c.participantCount ?? 0}</b> players in the lobby</span></div>
          <div className="chips" style={{ justifyContent: 'center', maxWidth: 640, margin: '0 auto' }}>
            {(c.recent || []).map((n, i) => <span key={n + i} className="chip on-dark">{n}</span>)}
          </div>
        </div>
      </div>
    );
  }

  // ---- running
  if (c.phase === 'starting') {
    return <div className="stage full">{banner}<div className="big-center"><p style={{ fontSize: '1.3rem', color: '#c9c6ee' }}>Here we go!</p><div className="countdown-num" key={startIn}>{startIn || 'Go'}</div></div></div>;
  }

  if (c.phase === 'open' && c.question) {
    const q = c.question;
    return (
      <div className="stage full">
        {banner}
        <div className="stage-top">
          <span>Question <b>{q.index + 1}</b> of {q.total}{q.sectionTitle ? ` · ${q.sectionTitle}` : ''}</span>
          <TimerRing key={q.index} endsAt={q.endsAt} durationMs={q.durationMs} now={c.now} />
        </div>
        <h2 className="q-text">{q.text}</h2>
        <OptionGrid options={q.options} mode={c.answered ? 'locked' : 'pick'} selected={c.answered ? c.selected : pick} onPick={setPick} />
        <div className="lock-row">
          {c.answered ? <span className="status-pill" style={{ fontSize: '1.05rem' }}><Lock size={17} /> Answer locked in. Waiting for the clock…</span>
            : <button className="btn btn-primary btn-lg" disabled={pick === null || busy} onClick={lockIn}>{busy ? <Spinner /> : <><Zap size={20} /> Lock in answer</>}</button>}
        </div>
        {msg && <div className="alert error center" role="alert" style={{ maxWidth: 420, margin: '10px auto 0' }}>{msg}</div>}
      </div>
    );
  }

  if (c.phase === 'closed' && c.closed) {
    const r = c.lastResult;
    const tone = !r || r.selected === null ? 'none' : r.isCorrect ? 'good' : 'bad';
    return (
      <div className="stage full">
        {banner}
        <div className="stage-top"><span>Question <b>{c.closed.index + 1}</b> of {c.closed.total}</span><span className="status-pill">{c.closed.isLast ? 'Final results next' : `Next question in ${nextIn || 0}s`}</span></div>
        <div className={`result-card ${tone}`} style={tone === 'none' ? null : tone === 'good' ? null : null}>
          <h2 className="row" style={{ justifyContent: 'center' }}>{tone === 'good' ? <><Check size={34} strokeWidth={3} /> Correct!</> : tone === 'bad' ? <><X size={34} strokeWidth={3} /> Not quite</> : 'Time ran out'}</h2>
          <div className="pts">{r ? `+${r.points}` : '+0'}</div>
          {tone === 'good' && <p>{r.questionRank === 1 ? 'Fastest correct answer!' : `${ordinal(r.questionRank)} fastest correct answer`}</p>}
          {tone === 'none' && <p>You did not answer this one.</p>}
        </div>
        <div className="stats-line"><span className="status-pill">Rank <b>{r?.rank ?? me.rank ?? '-'}</b></span><span className="status-pill"><b>{r?.score ?? me.score ?? 0}</b> points</span></div>
        <OptionGrid options={c.closed.options} mode="reveal" correct={c.closed.correctOption} />
        <div style={{ maxWidth: 480, margin: '22px auto 0', width: '100%' }}><Leaderboard rows={c.leaderboard} meId={String(user.id)} dark limit={5} /></div>
      </div>
    );
  }

  return <div className="stage full">{banner}<div className="big-center"><Spinner /><p style={{ color: '#c9c6ee' }}>Syncing with the game…</p></div></div>;
}
