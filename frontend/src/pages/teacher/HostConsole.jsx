import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Copy, Play, SkipForward, StopCircle, Users, Wifi, WifiOff, XCircle, ChevronRight, BarChart3 } from 'lucide-react';
import useCompetition from '../../hooks/useCompetition';
import TimerRing, { useCountdown } from '../../components/common/TimerRing';
import OptionGrid from '../../components/competition/OptionGrid';
import Leaderboard, { Podium } from '../../components/leaderboard/Leaderboard';
import StatusBadge from '../../components/common/StatusBadge';
import Modal from '../../components/common/Modal';
import Avatar from '../../components/common/Avatar';
import { PageLoading } from '../../components/common/Spinner';
import { useToast } from '../../context/ToastContext';
import { joinUrl } from '../../utils/format';

export default function HostConsole() {
  const { id } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const c = useCompetition(id, 'teacher');
  const [confirm, setConfirm] = useState(null); // 'end' | 'cancel'
  const startIn = useCountdown(c.phase === 'starting' ? c.startsAt : 0, c.now);
  const nextIn = useCountdown(c.phase === 'closed' ? c.closed?.nextAt : 0, c.now);

  const run = async (event) => {
    const r = await c.host(event);
    if (!r.ok) toast(r.error || 'That did not work', 'error');
    return r;
  };
  const copy = async (text, msg) => { try { await navigator.clipboard.writeText(text); toast(msg); } catch { toast('Copy failed - select the text instead', 'error'); } };

  if (c.loading) return <PageLoading />;
  if (c.error) return <div className="card"><div className="empty"><h3>Cannot open this competition</h3><p>{c.error}</p><Link className="btn btn-dark" to="/teacher">Back to dashboard</Link></div></div>;

  const header = (
    <div className="page-head">
      <div>
        <div className="row wrap"><h1>{c.title}</h1><StatusBadge status={c.status} />
          <span className={`badge ${c.connected ? 'published' : 'running'}`}>{c.connected ? <Wifi size={13} /> : <WifiOff size={13} />}{c.connected ? 'Connected' : 'Reconnecting'}</span></div>
        <p>Join code <b style={{ letterSpacing: '.12em' }}>{c.joinCode}</b> · {c.participantCount ?? 0} players</p>
      </div>
      <div className="row wrap">
        {c.status === 'waiting' && <button className="btn btn-danger" onClick={() => setConfirm('cancel')}><XCircle size={17} /> Cancel</button>}
        {c.status === 'running' && <button className="btn btn-danger" onClick={() => setConfirm('end')}><StopCircle size={17} /> End now</button>}
      </div>
    </div>
  );

  const confirmModal = confirm && (
    <Modal title={confirm === 'end' ? 'End the competition now?' : 'Cancel this competition?'} onClose={() => setConfirm(null)}
      footer={<><button className="btn btn-ghost" onClick={() => setConfirm(null)}>Keep going</button>
        <button className="btn btn-dark" onClick={async () => { const e = confirm; setConfirm(null); const r = await run(e === 'end' ? 'end' : 'cancel'); if (r.ok && e === 'cancel') nav('/teacher'); }}>{confirm === 'end' ? 'End and save results' : 'Cancel competition'}</button></>}>
      <p>{confirm === 'end' ? 'Scores so far are saved and players see the final leaderboard.' : 'Players waiting in the lobby will be told it was cancelled.'}</p>
    </Modal>
  );

  if (c.status === 'cancelled') return <>{header}<div className="card empty"><h3>This competition was cancelled</h3><Link className="btn btn-dark" to="/teacher">Back to dashboard</Link></div></>;

  if (c.status === 'completed') {
    return (
      <>
        {header}
        <div className="stage">
          <h2 className="center" style={{ marginBottom: 22 }}>Final standings</h2>
          <Podium rows={c.leaderboard} />
          <div style={{ maxWidth: 560, margin: '0 auto' }}><Leaderboard rows={c.leaderboard} dark /></div>
          <div className="row" style={{ justifyContent: 'center', marginTop: 24 }}>
            <Link className="btn btn-primary" to={`/teacher/competitions/${id}/results`}><BarChart3 size={18} /> Full results</Link>
            <Link className="btn btn-ghost" style={{ color: '#fff', borderColor: 'rgba(255,255,255,.25)' }} to="/teacher">Dashboard</Link>
          </div>
        </div>
      </>
    );
  }

  if (c.status === 'waiting') {
    const players = c.participants || [];
    return (
      <>
        {header}
        <div className="card card-pad center stack" style={{ alignItems: 'center', padding: '36px 20px' }}>
          <p className="muted">Students go to <b>{window.location.host}</b> and enter</p>
          <div className="code-display" aria-label={`Join code ${c.joinCode.split('').join(' ')}`}>{c.joinCode}</div>
          <div className="row wrap" style={{ justifyContent: 'center' }}>
            <button className="btn btn-ghost btn-sm" onClick={() => copy(c.joinCode, 'Code copied')}><Copy size={15} /> Copy code</button>
            <button className="btn btn-ghost btn-sm" onClick={() => copy(joinUrl(c.joinCode), 'Join link copied')}><Copy size={15} /> Copy join link</button>
          </div>
        </div>
        <div className="card mt">
          <div className="card-head"><h3 className="row"><Users size={19} /> Lobby</h3><span className="muted small">{c.participantCount ?? 0} joined · {c.onlineCount ?? 0} online</span></div>
          <div className="card-pad">
            {players.length === 0 ? <p className="muted center">Waiting for the first student to join…</p>
              : <div className="chips">{players.map((p) => <span key={p.id} className={`chip ${p.online ? '' : 'off'}`}><Avatar name={p.name} size="sm" />{p.name}</span>)}</div>}
          </div>
        </div>
        <div className="row mt" style={{ justifyContent: 'flex-end' }}>
          <button className="btn btn-primary btn-lg" disabled={!c.participantCount || !c.connected} onClick={() => run('start')}><Play size={20} /> Start competition</button>
        </div>
        {confirmModal}
      </>
    );
  }

  // ---------------- running ----------------
  const q = c.question;
  const cl = c.closed;
  return (
    <>
      {header}
      <div className="host-grid">
        <div className="stage">
          {c.phase === 'starting' && <div className="big-center"><p>Get ready…</p><div className="countdown-num" key={startIn}>{startIn || 'Go'}</div></div>}

          {c.phase === 'open' && q && (
            <>
              <div className="stage-top">
                <span>Question <b>{q.index + 1}</b> of {q.total}{q.sectionTitle ? ` · ${q.sectionTitle}` : ''}</span>
                <TimerRing key={q.index} endsAt={q.endsAt} durationMs={q.durationMs} now={c.now} />
              </div>
              <h2 className="q-text">{q.text}</h2>
              <OptionGrid options={q.options} mode="locked" />
              <div style={{ marginTop: 22 }}>
                <div className="row spread small" style={{ color: '#c9c6ee', marginBottom: 6 }}><span>Answered</span><b style={{ color: '#fff' }}>{c.answeredCount} / {c.participantCount}</b></div>
                <div className="progress"><i style={{ width: `${c.participantCount ? (c.answeredCount / c.participantCount) * 100 : 0}%` }} /></div>
              </div>
              <div className="row" style={{ justifyContent: 'center', marginTop: 20 }}><button className="btn btn-primary" onClick={() => run('skip')}><SkipForward size={17} /> Close question now</button></div>
            </>
          )}

          {c.phase === 'closed' && cl && (
            <>
              <div className="stage-top"><span>Question <b>{cl.index + 1}</b> of {cl.total} · results</span><span className="status-pill">{cl.answeredCount} of {cl.participantCount} answered</span></div>
              <h2 className="q-text">{cl.questionText}</h2>
              <OptionGrid options={cl.options} mode="reveal" correct={cl.correctOption} counts={cl.counts} />
              <div className="row" style={{ justifyContent: 'center', marginTop: 22 }}>
                <button className="btn btn-primary btn-lg" onClick={() => run('next')}>{cl.isLast ? 'Show final results' : 'Next question'} <ChevronRight size={19} /></button>
                <span style={{ color: '#c9c6ee' }}>{nextIn ? `auto in ${nextIn}s` : ''}</span>
              </div>
            </>
          )}
        </div>

        <aside className="card">
          <div className="card-head"><h3>Leaderboard</h3><span className="muted small">Top 10</span></div>
          <div className="card-pad"><Leaderboard rows={c.leaderboard} /></div>
        </aside>
      </div>
      {confirmModal}
    </>
  );
}
