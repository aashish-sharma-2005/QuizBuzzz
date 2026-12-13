import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { ArrowLeft, ArrowDown, ArrowUp, Check, Plus, Pencil, Trash2, Radio, X, Send } from 'lucide-react';
import api, { errMsg } from '../../api/axios';
import StatusBadge from '../../components/common/StatusBadge';
import Modal from '../../components/common/Modal';
import { PageLoading, Spinner } from '../../components/common/Spinner';
import { useToast } from '../../context/ToastContext';
import { LETTERS } from '../../utils/format';

function QuestionEditor({ initial, onSave, onClose }) {
  const [text, setText] = useState(initial?.questionText || '');
  const [options, setOptions] = useState(initial?.options?.length ? initial.options : ['', '', '', '']);
  const [correct, setCorrect] = useState(initial ? initial.correctOption : null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const setOpt = (i, v) => setOptions(options.map((o, k) => (k === i ? v : o)));
  const removeOpt = (i) => { setOptions(options.filter((_, k) => k !== i)); setCorrect(correct === i ? null : correct > i ? correct - 1 : correct); };

  const save = async () => {
    const clean = options.map((o) => o.trim());
    if (text.trim().length < 3) return setError('Write the question');
    if (clean.some((o) => !o)) return setError('Fill in every option, or remove the empty ones');
    if (new Set(clean.map((o) => o.toLowerCase())).size !== clean.length) return setError('Options must be different from each other');
    if (correct === null) return setError('Mark the correct option with the tick');
    setBusy(true); setError('');
    try { await onSave({ questionText: text.trim(), options: clean, correctOption: correct }); } catch (e) { setError(errMsg(e)); setBusy(false); }
  };

  return (
    <Modal wide title={initial ? 'Edit question' : 'Add question'} onClose={onClose}
      footer={<><button className="btn btn-ghost" onClick={onClose}>Cancel</button><button className="btn btn-primary" onClick={save} disabled={busy}>{busy ? <Spinner /> : 'Save question'}</button></>}>
      <div className="stack">
        {error && <div className="alert error" role="alert">{error}</div>}
        <div className="field"><label htmlFor="qt">Question</label><textarea id="qt" className="textarea" autoFocus maxLength={500} value={text} onChange={(e) => setText(e.target.value)} placeholder="Which planet is closest to the Sun?" /></div>
        <div className="field">
          <label>Options <span className="muted" style={{ fontWeight: 500 }}>- tick the correct one</span></label>
          <div className="stack-sm">
            {options.map((o, i) => (
              <div className="opt-edit" key={i}>
                <button type="button" className={`radio-pick ${correct === i ? 'on' : ''}`} onClick={() => setCorrect(i)} aria-label={`Mark option ${LETTERS[i]} as correct`} aria-pressed={correct === i}><Check size={15} strokeWidth={3} /></button>
                <span className="letter" data-i={i}>{LETTERS[i]}</span>
                <input className="input" value={o} maxLength={200} onChange={(e) => setOpt(i, e.target.value)} placeholder={`Option ${LETTERS[i]}`} aria-label={`Option ${LETTERS[i]}`} />
                {options.length > 2 && <button type="button" className="icon-btn danger" onClick={() => removeOpt(i)} aria-label={`Remove option ${LETTERS[i]}`}><X size={16} /></button>}
              </div>
            ))}
          </div>
          {options.length < 6 && <button type="button" className="btn btn-ghost btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => setOptions([...options, ''])}><Plus size={15} /> Add option</button>}
        </div>
      </div>
    </Modal>
  );
}

export default function QuizBuilder() {
  const { id } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const [quiz, setQuiz] = useState(null);
  const [meta, setMeta] = useState({ title: '', description: '' });
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState([]);
  const [editor, setEditor] = useState(null); // { sectionId, question? }
  const [confirm, setConfirm] = useState(null); // { kind, item }
  const [newSection, setNewSection] = useState('');

  const load = useCallback(async () => {
    try { const q = (await api.get(`/quizzes/${id}`)).data.quiz; setQuiz(q); setMeta({ title: q.title, description: q.description || '' }); }
    catch (e) { toast(errMsg(e), 'error'); nav('/teacher'); }
  }, [id, nav, toast]);
  useEffect(() => { if (id) load(); else { setQuiz(null); setMeta({ title: '', description: '' }); } }, [id, load]);

  const act = async (fn, okMsg) => {
    try { await fn(); if (okMsg) toast(okMsg); await load(); return true; } catch (e) { toast(errMsg(e), 'error'); return false; }
  };

  // ----- new quiz form
  if (!id) {
    const create = async (e) => {
      e.preventDefault(); setBusy(true);
      try { const r = await api.post('/quizzes', meta); nav(`/teacher/quizzes/${r.data.quiz._id}`, { replace: true }); }
      catch (err) { toast(errMsg(err), 'error'); setBusy(false); }
    };
    return (
      <>
        <div className="page-head"><div><h1>New quiz</h1><p>Start with a title. You will add sections and questions next.</p></div></div>
        <form className="card card-pad stack" style={{ maxWidth: 560 }} onSubmit={create}>
          <div className="field"><label htmlFor="t">Quiz title</label><input id="t" className="input" required minLength={2} maxLength={120} autoFocus value={meta.title} onChange={(e) => setMeta({ ...meta, title: e.target.value })} placeholder="Chapter 4 revision" /></div>
          <div className="field"><label htmlFor="d">Description <span className="muted" style={{ fontWeight: 500 }}>(optional)</span></label><textarea id="d" className="textarea" maxLength={500} value={meta.description} onChange={(e) => setMeta({ ...meta, description: e.target.value })} /></div>
          <div className="row"><button className="btn btn-primary" disabled={busy}>{busy ? <Spinner /> : 'Create quiz'}</button><Link className="btn btn-ghost" to="/teacher">Cancel</Link></div>
        </form>
      </>
    );
  }

  if (!quiz) return <PageLoading />;
  const total = quiz.sections.reduce((a, s) => a + s.questions.length, 0);
  const published = quiz.status === 'published';

  const saveMeta = () => act(() => api.put(`/quizzes/${id}`, meta), 'Details saved');
  const publish = async () => {
    setProblems([]);
    try { await api.post(`/quizzes/${id}/publish`); toast('Published'); load(); }
    catch (e) { if (e.response?.status === 422) setProblems(e.response.data.problems); else toast(errMsg(e), 'error'); }
  };
  const host = async () => {
    try { const r = await api.post('/competitions', { quizId: id }); nav(`/teacher/host/${r.data.competition._id}`); } catch (e) { toast(errMsg(e), 'error'); }
  };
  const move = (idx, dir) => {
    const ids = quiz.sections.map((s) => s._id); const j = idx + dir;
    [ids[idx], ids[j]] = [ids[j], ids[idx]];
    act(() => api.put(`/quizzes/${id}/sections/reorder`, { ids }));
  };
  const renameSection = (s, title) => { if (title.trim() && title.trim() !== s.title) act(() => api.put(`/sections/${s._id}`, { title: title.trim(), description: s.description }), 'Section renamed'); };
  const addSection = async (e) => {
    e.preventDefault(); if (!newSection.trim()) return;
    if (await act(() => api.post(`/quizzes/${id}/sections`, { title: newSection.trim() }), 'Section added')) setNewSection('');
  };
  const saveQuestion = async (body) => {
    if (editor.question) await api.put(`/questions/${editor.question._id}`, body); else await api.post(`/sections/${editor.sectionId}/questions`, body);
    toast(editor.question ? 'Question saved' : 'Question added'); setEditor(null); load();
  };
  const doDelete = () => {
    const { kind, item } = confirm; setConfirm(null);
    act(() => api.delete(kind === 'section' ? `/sections/${item._id}` : `/questions/${item._id}`), kind === 'section' ? 'Section deleted' : 'Question deleted');
  };

  return (
    <>
      <div className="page-head">
        <div>
          <Link to="/teacher" className="muted small row" style={{ gap: 6, marginBottom: 6, textDecoration: 'none' }}><ArrowLeft size={15} /> Dashboard</Link>
          <div className="row wrap"><h1>{quiz.title}</h1><StatusBadge status={quiz.status} /></div>
          <p>{quiz.sections.length} sections · {total} questions · 30 seconds per question</p>
        </div>
        <div className="row wrap">
          {published && <button className="btn btn-ghost" onClick={() => act(() => api.post(`/quizzes/${id}/unpublish`), 'Moved to draft')}>Move to draft</button>}
          {published ? <button className="btn btn-primary" onClick={host}><Radio size={18} /> Host live</button> : <button className="btn btn-primary" onClick={publish}><Send size={17} /> Publish quiz</button>}
        </div>
      </div>

      {problems.length > 0 && <div className="alert error" style={{ marginBottom: 16 }} role="alert"><b>Fix these before publishing</b><ul>{problems.map((p) => <li key={p}>{p}</li>)}</ul></div>}

      <div className="builder">
        <div className="card card-pad stack sticky-col">
          <h3>Details</h3>
          <div className="field"><label htmlFor="t">Title</label><input id="t" className="input" maxLength={120} value={meta.title} onChange={(e) => setMeta({ ...meta, title: e.target.value })} /></div>
          <div className="field"><label htmlFor="d">Description</label><textarea id="d" className="textarea" maxLength={500} value={meta.description} onChange={(e) => setMeta({ ...meta, description: e.target.value })} /></div>
          <button className="btn btn-dark" onClick={saveMeta} disabled={meta.title === quiz.title && meta.description === (quiz.description || '')}>Save details</button>
        </div>

        <div className="stack">
          {quiz.sections.map((s, si) => (
            <section key={s._id} className="card section-card">
              <div className="card-head">
                <input className="section-title" defaultValue={s.title} maxLength={120} aria-label="Section title" onBlur={(e) => renameSection(s, e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.target.blur()} />
                <div className="row" style={{ gap: 2 }}>
                  <button className="icon-btn" disabled={si === 0} onClick={() => move(si, -1)} aria-label="Move section up"><ArrowUp size={16} /></button>
                  <button className="icon-btn" disabled={si === quiz.sections.length - 1} onClick={() => move(si, 1)} aria-label="Move section down"><ArrowDown size={16} /></button>
                  <button className="icon-btn danger" onClick={() => setConfirm({ kind: 'section', item: s })} aria-label="Delete section"><Trash2 size={16} /></button>
                </div>
              </div>
              {s.questions.map((q, qi) => (
                <div className="q-item" key={q._id}>
                  <span className="q-num">{qi + 1}</span>
                  <div className="grow">
                    <b>{q.questionText}</b>
                    <div className="q-opts">{q.options.map((o, i) => <span key={i} className={`q-opt ${i === q.correctOption ? 'right' : ''}`}><span className="letter" data-i={i}>{LETTERS[i]}</span><span className="ellipsis">{o}</span>{i === q.correctOption && <Check size={15} />}</span>)}</div>
                  </div>
                  <div className="row" style={{ gap: 2, alignSelf: 'flex-start' }}>
                    <button className="icon-btn" onClick={() => setEditor({ sectionId: s._id, question: q })} aria-label="Edit question"><Pencil size={16} /></button>
                    <button className="icon-btn danger" onClick={() => setConfirm({ kind: 'question', item: q })} aria-label="Delete question"><Trash2 size={16} /></button>
                  </div>
                </div>
              ))}
              <div style={{ padding: 14 }}><button className="btn btn-ghost btn-sm" onClick={() => setEditor({ sectionId: s._id })}><Plus size={16} /> Add question</button></div>
            </section>
          ))}

          <form className="card card-pad row" onSubmit={addSection}>
            <input className="input" placeholder={quiz.sections.length ? 'Name the next section' : 'Name your first section, e.g. Warm-up'} maxLength={120} value={newSection} onChange={(e) => setNewSection(e.target.value)} aria-label="New section name" />
            <button className="btn btn-dark nowrap" disabled={!newSection.trim()}><Plus size={17} /> Add section</button>
          </form>
        </div>
      </div>

      {editor && <QuestionEditor initial={editor.question} onSave={saveQuestion} onClose={() => setEditor(null)} />}
      {confirm && (
        <Modal title={`Delete this ${confirm.kind}?`} onClose={() => setConfirm(null)} footer={<><button className="btn btn-ghost" onClick={() => setConfirm(null)}>Keep it</button><button className="btn btn-dark" onClick={doDelete}>Delete {confirm.kind}</button></>}>
          <p>{confirm.kind === 'section' ? `"${confirm.item.title}" and every question inside it will be removed.` : 'This question will be removed from the quiz.'}</p>
        </Modal>
      )}
    </>
  );
}
