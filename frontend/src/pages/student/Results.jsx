import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Minus, X } from 'lucide-react';
import api, { errMsg } from '../../api/axios';
import { PageLoading } from '../../components/common/Spinner';
import Leaderboard from '../../components/leaderboard/Leaderboard';
import { useAuth } from '../../context/AuthContext';
import { LETTERS, ordinal, seconds } from '../../utils/format';

export default function Results() {
  const { id } = useParams();
  const { user } = useAuth();
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => { api.get(`/results/me/${id}`).then((r) => setD(r.data)).catch((e) => setErr(errMsg(e))); }, [id]);
  if (err) return <div className="card empty"><h3>Result not available</h3><p>{err}</p><Link className="btn btn-dark" to="/student">Back home</Link></div>;
  if (!d) return <PageLoading />;
  const { result: r } = d;
  return (
    <>
      <Link to="/student/results" className="muted small row" style={{ gap: 6, marginBottom: 10, textDecoration: 'none' }}><ArrowLeft size={15} /> My results</Link>
      <div className="stage" style={{ marginBottom: 20, textAlign: 'center' }}>
        <p style={{ color: '#c9c6ee', fontWeight: 600 }}>{d.title}</p>
        <div className="countdown-num" style={{ fontSize: 'clamp(4rem,12vw,7rem)' }}>{ordinal(r.finalRank)}</div>
        <p style={{ color: '#c9c6ee' }}>of {d.players} players</p>
        <div className="stats-line mt"><span className="status-pill"><b>{r.totalScore}</b> points</span><span className="status-pill"><b>{r.correctAnswers}/{r.totalQuestions}</b> correct</span><span className="status-pill"><b>{seconds(r.correctAnswers ? r.totalResponseTimeMs / r.correctAnswers : null)}</b> avg. on correct</span></div>
      </div>
      <div className="grid-2" style={{ alignItems: 'start' }}>
        <div className="card"><div className="card-head"><h3>Leaderboard</h3></div><div className="card-pad"><Leaderboard rows={d.leaderboard} meId={String(user.id)} /></div></div>
        <div className="card"><div className="card-head"><h3>Your answers</h3></div>
          {d.review.map((q) => (
            <div className="review-item" key={q.index}>
              <span className={`tick ${q.selected === null ? 'skip' : q.isCorrect ? 'ok' : 'no'}`}>{q.selected === null ? <Minus size={15} /> : q.isCorrect ? <Check size={15} strokeWidth={3} /> : <X size={15} strokeWidth={3} />}</span>
              <div className="grow"><b>{q.index + 1}. {q.questionText}</b>
                <div className="muted small">{q.selected === null ? 'You did not answer' : `You chose ${LETTERS[q.selected]}: ${q.options[q.selected]}`}</div>
                {!q.isCorrect && q.correctOption != null && <div className="small" style={{ color: '#0b7a59', fontWeight: 700 }}>Correct: {LETTERS[q.correctOption]}: {q.options[q.correctOption]}</div>}</div>
              <b>{q.points ? `+${q.points}` : '0'}</b>
            </div>))}
        </div>
      </div>
    </>
  );
}
