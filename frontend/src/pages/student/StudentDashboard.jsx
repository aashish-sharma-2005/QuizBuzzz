import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Gamepad2, Medal, Star, Radio } from 'lucide-react';
import api from '../../api/axios';
import JoinForm from './JoinForm';
import { useAuth } from '../../context/AuthContext';
import { ordinal } from '../../utils/format';

export default function StudentDashboard() {
  const { user } = useAuth();
  const [results, setResults] = useState([]);
  const [active, setActive] = useState([]);
  useEffect(() => {
    api.get('/results/me').then((r) => setResults(r.data.results)).catch(() => {});
    api.get('/competitions/active').then((r) => setActive(r.data.competitions)).catch(() => {});
  }, []);
  const best = results.length ? Math.min(...results.map((r) => r.finalRank || 999)) : null;
  const points = results.reduce((a, r) => a + r.totalScore, 0);

  return (
    <div className="stack" style={{ gap: 24 }}>
      {active.map((c) => (
        <div className="banner" key={c.id}><Radio size={22} color="#ffc21a" />
          <div className="grow"><b>{c.title}</b><span>{c.status === 'running' ? 'Game in progress' : 'Waiting to start'} · code {c.joinCode}</span></div>
          <Link to={`/play/${c.id}`} className="btn btn-primary btn-sm">Rejoin</Link></div>
      ))}

      <section className="join-hero">
        <div><h1>Ready to play, {user.name.split(' ')[0]}?</h1><p>Enter the code from your teacher's screen to jump into the lobby.</p></div>
        <div className="card card-pad"><JoinForm /></div>
      </section>

      <div className="grid-3">
        <div className="card stat"><span className="stat-ic tone-violet"><Gamepad2 size={22} /></span><div><b>{results.length}</b><span>Games played</span></div></div>
        <div className="card stat"><span className="stat-ic tone-buzz"><Medal size={22} /></span><div><b>{best && best < 999 ? ordinal(best) : '-'}</b><span>Best finish</span></div></div>
        <div className="card stat"><span className="stat-ic tone-mint"><Star size={22} /></span><div><b>{points}</b><span>Total points</span></div></div>
      </div>

      <section>
        <div className="row spread" style={{ marginBottom: 12 }}><h2>Recent games</h2>{results.length > 3 && <Link to="/student/results">See all</Link>}</div>
        <div className="card">
          {results.length === 0 ? <div className="empty"><h3>No games yet</h3><p>Your scores and rankings will show up here after your first game.</p></div> :
            results.slice(0, 3).map((r) => (
              <Link key={r._id} to={`/student/results/${r.competitionId}`} className="review-item" style={{ textDecoration: 'none', color: 'inherit', alignItems: 'center' }}>
                <span className={`medal m${Math.min(r.finalRank, 4)} avatar`} style={r.finalRank > 3 ? { background: 'var(--paper)' } : null}>{r.finalRank}</span>
                <div className="grow"><b>{r.title}</b><div className="muted small">{ordinal(r.finalRank)} of {r.players} · {r.correctAnswers}/{r.totalQuestions} correct</div></div>
                <b>{r.totalScore} pts</b>
              </Link>))}
        </div>
      </section>
    </div>
  );
}
