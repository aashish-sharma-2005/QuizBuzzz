import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errMsg } from '../../api/axios';
import StatusBadge from '../../components/common/StatusBadge';
import { PageLoading, Empty } from '../../components/common/Spinner';
import { useToast } from '../../context/ToastContext';
import { fmtDate } from '../../utils/format';

export default function Competitions() {
  const toast = useToast();
  const [rows, setRows] = useState(null);
  useEffect(() => { api.get('/competitions').then((r) => setRows(r.data.competitions)).catch((e) => { toast(errMsg(e), 'error'); setRows([]); }); }, [toast]);
  if (!rows) return <PageLoading />;
  return (
    <>
      <div className="page-head"><div><h1>Competitions</h1><p>Every live session you have created.</p></div></div>
      <div className="card">
        {rows.length === 0 ? <Empty title="No competitions yet">Publish a quiz, then choose Host live on your dashboard.</Empty> : (
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Quiz</th><th>Status</th><th>Code</th><th className="num">Players</th><th>Created</th><th /></tr></thead>
            <tbody>{rows.map((c) => (
              <tr key={c._id}>
                <td><b>{c.quizTitle}</b></td><td><StatusBadge status={c.status} /></td>
                <td><code style={{ fontWeight: 700, letterSpacing: '.1em' }}>{c.joinCode}</code></td>
                <td className="num">{c.participantCount}</td><td className="nowrap">{fmtDate(c.createdAt)}</td>
                <td className="num">
                  {['waiting', 'running'].includes(c.status) && <Link className="btn btn-primary btn-sm" to={`/teacher/host/${c._id}`}>Open console</Link>}
                  {c.status === 'completed' && <Link className="btn btn-ghost btn-sm" to={`/teacher/competitions/${c._id}/results`}>View results</Link>}
                </td>
              </tr>))}</tbody>
          </table></div>
        )}
      </div>
    </>
  );
}
