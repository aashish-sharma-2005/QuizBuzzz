import { useCallback, useEffect, useRef, useState } from 'react';
import { createSocket, emitAck } from '../services/socket';

/**
 * Live connection to one competition (student player or teacher host).
 * The server owns the clock: we only keep an offset so the countdown matches the server deadline.
 */
export default function useCompetition(competitionId, role) {
  const [s, setS] = useState({ loading: true, error: null, connected: false, status: 'waiting', phase: 'idle', leaderboard: [], recent: [], participants: [] });
  const sockRef = useRef(null);
  const stateRef = useRef(s);
  stateRef.current = s;
  const offset = useRef(0); // serverTime - clientTime
  const patch = useCallback((p) => setS((o) => ({ ...o, ...(typeof p === 'function' ? p(o) : p) })), []);

  const applyState = useCallback((st) => {
    offset.current = st.serverNow - Date.now();
    patch({
      loading: false, error: null, title: st.title, joinCode: st.joinCode, status: st.status, phase: st.phase, index: st.index, total: st.total,
      participantCount: st.participantCount, onlineCount: st.onlineCount, leaderboard: st.leaderboard || [],
      question: st.question, closed: st.closed, startsAt: st.startsAt, me: st.me || null,
      answered: !!st.answered, selected: st.selected ?? null, lastResult: st.lastResult || null,
      answeredCount: st.answeredCount || 0, participants: st.participants || [], final: null,
    });
  }, [patch]);

  useEffect(() => {
    const socket = createSocket();
    sockRef.current = socket;
    const enter = role === 'teacher' ? 'host:join' : 'competition:enter';

    const join = async () => {
      const res = await emitAck(socket, enter, { competitionId });
      if (!res.ok) return patch({ loading: false, error: res.error || 'Could not join this competition' });
      applyState(res.state);
    };

    socket.on('connect', () => { patch({ connected: true }); join(); });
    socket.on('disconnect', () => patch({ connected: false }));
    socket.on('connect_error', (e) => patch({ connected: false, loading: false, error: /Invalid|Authentication/.test(e.message) ? 'Your session has expired. Please log in again' : null }));

    socket.on('lobby:update', (d) => patch({ participantCount: d.count, onlineCount: d.online, recent: d.recent }));
    socket.on('host:lobby', (d) => patch({ participantCount: d.count, onlineCount: d.online, participants: d.participants }));
    socket.on('host:progress', (d) => patch({ answeredCount: d.answeredCount }));
    socket.on('competition:started', (d) => { offset.current = d.serverNow - Date.now(); patch({ status: 'running', phase: 'starting', startsAt: d.startsAt, total: d.total }); });
    socket.on('question:open', (q) => {
      offset.current = q.serverNow - Date.now();
      patch({ status: 'running', phase: 'open', question: q, index: q.index, total: q.total, closed: null, lastResult: null, answered: false, selected: null, answeredCount: 0 });
    });
    socket.on('question:closed', (c) => { offset.current = c.serverNow - Date.now(); patch({ phase: 'closed', closed: c, leaderboard: c.leaderboard, question: null }); });
    socket.on('answer:result', (r) => patch((o) => ({ lastResult: r, me: { ...(o.me || {}), score: r.score, rank: r.rank } })));
    socket.on('competition:completed', (d) => patch({ status: 'completed', phase: 'idle', leaderboard: d.leaderboard, question: null, closed: null }));
    socket.on('me:final', (f) => patch({ final: f }));
    socket.on('competition:cancelled', () => patch({ status: 'cancelled' }));

    return () => { socket.removeAllListeners(); socket.disconnect(); };
  }, [competitionId, role, applyState, patch]);

  const now = useCallback(() => Date.now() + offset.current, []);

  const submit = useCallback(async (option) => {
    const q = stateRef.current.question;
    if (!q) return { ok: false, message: 'This question is closed' };
    const res = await emitAck(sockRef.current, 'answer:submit', { competitionId, questionIndex: q.index, option });
    if (res.status === 'accepted') patch({ answered: true, selected: option });
    return res;
  }, [competitionId, patch]);

  const host = useCallback((event) => emitAck(sockRef.current, `host:${event}`, { competitionId }), [competitionId]);

  return { ...s, now, submit, host };
}
