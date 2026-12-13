import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../../api/axios';
import { PageLoading } from '../../components/common/Spinner';
import { fmtDate, ordinal } from '../../utils/format';

export default function MyResults() {
  const nav = useNavigate();
  const [rows, setRows] = useState(null);
  useEffect(() => { api.get('/results/me').then((r) => setRows(r.data.results)).catch(() => setRows([])); }, []);
  if (!rows) return <PageLoading />;
  return (
    <>
      <div className="page-head"><div><h1>My results</h1><p>Every game you have played.</p></div></div>
      <div className="card">
        {rows.length === 0 ? <div className="empty"><h3>Nothing here yet</h3><p>Join a game with a code from your teacher.</p><Link className="btn btn-primary" to="/student">Join a game</Link></div> : (
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Quiz</th><th>Finished</th><th className="num">Rank</th><th className="num">Correct</th><th className="num">Score</th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r._id} className="click" onClick={() => nav(`/student/results/${r.competitionId}`)}>
                <td><Link to={`/student/results/${r.competitionId}`}><b>{r.title}</b></Link></td><td className="nowrap">{fmtDate(r.completedAt)}</td>
                <td className="num">{ordinal(r.finalRank)} / {r.players}</td><td className="num">{r.correctAnswers}/{r.totalQuestions}</td><td className="num"><b>{r.totalScore}</b></td>
              </tr>))}</tbody>
          </table></div>)}
      </div>
    </>
  );
}
