import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BookOpen, CheckCircle2, Trophy, Users, Plus, Pencil, Radio, Trash2, ListChecks, Layers } from 'lucide-react';
import api, { errMsg } from '../../api/axios';
import StatusBadge from '../../components/common/StatusBadge';
import Modal from '../../components/common/Modal';
import { PageLoading, Empty } from '../../components/common/Spinner';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

export default function TeacherDashboard() {
  const { user } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const [quizzes, setQuizzes] = useState(null);
  const [comps, setComps] = useState([]);
  const [del, setDel] = useState(null);

  const load = useCallback(async () => {
    try {
      const [q, c] = await Promise.all([api.get('/quizzes'), api.get('/competitions')]);
      setQuizzes(q.data.quizzes); setComps(c.data.competitions);
    } catch (e) { toast(errMsg(e), 'error'); setQuizzes([]); }
  }, [toast]);
  useEffect(() => { load(); }, [load]);

  const host = async (quiz) => {
    try { const r = await api.post('/competitions', { quizId: quiz._id }); nav(`/teacher/host/${r.data.competition._id}`); }
    catch (e) { toast(errMsg(e), 'error'); }
  };
  const remove = async () => {
    try { await api.delete(`/quizzes/${del._id}`); toast('Quiz deleted'); setDel(null); load(); }
    catch (e) { toast(errMsg(e), 'error'); setDel(null); }
  };

  if (!quizzes) return <PageLoading />;
  const live = comps.filter((c) => ['waiting', 'running'].includes(c.status));
  const done = comps.filter((c) => c.status === 'completed');
  const players = done.reduce((a, c) => a + c.participantCount, 0);

  return (
    <>
      <div className="page-head">
        <div><h1>Hello, {user.name.split(' ')[0]}</h1><p>Build quizzes, host live competitions and review results.</p></div>
        <Link to="/teacher/quizzes/new" className="btn btn-primary"><Plus size={18} /> New quiz</Link>
      </div>

      {live.map((c) => (
        <div key={c._id} className="banner" style={{ marginBottom: 12 }}>
          <Radio size={22} color="#ffc21a" />
          <div className="grow"><b>{c.quizTitle}</b><span>{c.status === 'running' ? 'Live now' : 'Waiting for players'} · code {c.joinCode} · {c.participantCount} joined</span></div>
          <Link to={`/teacher/host/${c._id}`} className="btn btn-primary btn-sm">Open console</Link>
        </div>
      ))}

      <div className="grid-4" style={{ margin: '20px 0 28px' }}>
        <div className="card stat"><span className="stat-ic tone-violet"><BookOpen size={22} /></span><div><b>{quizzes.length}</b><span>Quizzes</span></div></div>
        <div className="card stat"><span className="stat-ic tone-mint"><CheckCircle2 size={22} /></span><div><b>{quizzes.filter((q) => q.status === 'published').length}</b><span>Published</span></div></div>
        <div className="card stat"><span className="stat-ic tone-buzz"><Trophy size={22} /></span><div><b>{done.length}</b><span>Competitions held</span></div></div>
        <div className="card stat"><span className="stat-ic tone-sky"><Users size={22} /></span><div><b>{players}</b><span>Players reached</span></div></div>
      </div>

      <div className="row spread" style={{ marginBottom: 14 }}><h2>Your quizzes</h2></div>
      {quizzes.length === 0 ? (
        <div className="card"><Empty title="Create your first quiz" action={<Link to="/teacher/quizzes/new" className="btn btn-primary">New quiz</Link>}>Add sections and multiple-choice questions, then host it live in minutes.</Empty></div>
      ) : (
        <div className="grid-3">
          {quizzes.map((q) => (
            <div key={q._id} className="card quiz-card">
              <div className="row spread"><StatusBadge status={q.status} /></div>
              <div><h3>{q.title}</h3>{q.description && <p className="muted small ellipsis" style={{ marginTop: 4 }}>{q.description}</p>}</div>
              <div className="meta"><span><Layers size={15} /> {q.sectionCount} sections</span><span><ListChecks size={15} /> {q.questionCount} questions</span></div>
              <div className="row" style={{ marginTop: 'auto' }}>
                {q.status === 'published'
                  ? <button className="btn btn-primary btn-sm grow" onClick={() => host(q)}><Radio size={16} /> Host live</button>
                  : <Link to={`/teacher/quizzes/${q._id}`} className="btn btn-dark btn-sm grow"><Pencil size={15} /> Continue editing</Link>}
                {q.status === 'published' && <Link to={`/teacher/quizzes/${q._id}`} className="icon-btn" aria-label="Edit quiz" title="Edit"><Pencil size={17} /></Link>}
                <button className="icon-btn danger" onClick={() => setDel(q)} aria-label="Delete quiz" title="Delete"><Trash2 size={17} /></button>
              </div>
            </div>
          ))}
        </div>
      )}

      {del && (
        <Modal title="Delete this quiz?" onClose={() => setDel(null)} footer={<><button className="btn btn-ghost" onClick={() => setDel(null)}>Keep quiz</button><button className="btn btn-dark" onClick={remove}>Delete quiz</button></>}>
          <p><b>{del.title}</b> and all of its sections and questions will be removed. Past results stay in your history.</p>
        </Modal>
      )}
    </>
  );
}
