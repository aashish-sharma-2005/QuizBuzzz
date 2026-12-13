import { Fragment, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Download, X, Minus } from 'lucide-react';
import api, { errMsg } from '../../api/axios';
import { PageLoading } from '../../components/common/Spinner';
import { Rank } from '../../components/leaderboard/Leaderboard';
import StatusBadge from '../../components/common/StatusBadge';
import { useToast } from '../../context/ToastContext';
import { fmtDate, seconds, LETTERS } from '../../utils/format';

export default function CompetitionResults() {
  const { id } = useParams();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(null);
  const [review, setReview] = useState({});

  useEffect(() => { api.get(`/results/competition/${id}`).then((r) => setData(r.data)).catch((e) => toast(errMsg(e), 'error')); }, [id, toast]);

  const toggle = async (sid) => {
    setOpen(open === sid ? null : sid);
    if (!review[sid]) {
      try { const r = await api.get(`/results/competition/${id}/student/${sid}`); setReview((o) => ({ ...o, [sid]: r.data.review })); } catch (e) { toast(errMsg(e), 'error'); }
    }
  };
  const csv = async () => {
    const r = await api.get(`/results/competition/${id}/csv`, { responseType: 'blob' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(r.data); a.download = `quizbuzz-${data.competition.joinCode}.csv`; a.click(); URL.revokeObjectURL(a.href);
  };

  if (!data) return <PageLoading />;
  const { competition: c, standings, questionStats } = data;
  const avg = standings.length ? Math.round(standings.reduce((a, s) => a + s.score, 0) / standings.length) : 0;

  return (
    <>
      <div className="page-head">
        <div>
          <Link to="/teacher/competitions" className="muted small row" style={{ gap: 6, marginBottom: 6, textDecoration: 'none' }}><ArrowLeft size={15} /> Competitions</Link>
          <div className="row wrap"><h1>{c.quizTitle}</h1><StatusBadge status={c.status} /></div>
          <p>Code {c.joinCode} · {fmtDate(c.endedAt || c.createdAt)} · {standings.length} players · average score {avg}</p>
        </div>
        <button className="btn btn-ghost" onClick={csv}><Download size={17} /> Download CSV</button>
      </div>

      <div className="card">
        <div className="card-head"><h3>Standings</h3><span className="muted small">Select a player to see their answers</span></div>
        <div className="table-wrap"><table className="table">
          <thead><tr><th style={{ width: 70 }}>Rank</th><th>Player</th><th className="num">Score</th><th className="num">Correct</th><th className="num">Answered</th><th className="num">Time on correct</th></tr></thead>
          <tbody>{standings.map((s) => (
            <Fragment key={s.studentId}>
              <tr className="click" onClick={() => toggle(s.studentId)}>
                <td><Rank rank={s.rank} /></td><td><b>{s.name}</b></td><td className="num"><b>{s.score}</b></td>
                <td className="num">{s.correct}/{questionStats.length}</td><td className="num">{s.answered}</td><td className="num">{seconds(s.totalMs)}</td>
              </tr>
              {open === s.studentId && (
                <tr><td colSpan={6} style={{ background: '#faf9ff', padding: 0 }}>
                  {!review[s.studentId] ? <div className="page-loading" style={{ minHeight: 70 }}><span className="spinner" /></div> : review[s.studentId].map((r) => (
                    <div className="review-item" key={r.index}>
                      <span className={`tick ${r.selected === null ? 'skip' : r.isCorrect ? 'ok' : 'no'}`}>{r.selected === null ? <Minus size={15} /> : r.isCorrect ? <Check size={15} strokeWidth={3} /> : <X size={15} strokeWidth={3} />}</span>
                      <div className="grow"><b>{r.index + 1}. {r.questionText}</b>
                        <div className="muted small">{r.selected === null ? 'No answer' : `Chose ${LETTERS[r.selected]}: ${r.options[r.selected]}`}{!r.isCorrect && r.correctOption != null ? ` · Correct: ${LETTERS[r.correctOption]}` : ''}</div></div>
                      <b>{r.points ? `+${r.points}` : '0'}</b>
                    </div>))}
                </td></tr>
              )}
            </Fragment>))}</tbody>
        </table></div>
      </div>

      <div className="card mt-lg">
        <div className="card-head"><h3>Question performance</h3><span className="muted small">Share of players who got it right</span></div>
        <div className="card-pad bars">
          {questionStats.map((q) => {
            const pct = standings.length ? Math.round((q.correct / standings.length) * 100) : 0;
            return (
              <div className="bar-row" key={q.index}><span><b>{q.index + 1}.</b> {q.questionText}</span><div className="meter"><i style={{ width: `${pct}%`, background: pct < 40 ? 'var(--coral)' : pct < 70 ? 'var(--buzz)' : 'var(--mint)' }} /></div><b className="num">{pct}%</b></div>
            );
          })}
        </div>
      </div>
    </>
  );
}
