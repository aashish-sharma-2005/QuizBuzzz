const svc = require('../services/competition.service');

/** Wraps a handler so every event gets a consistent { ok, ... } acknowledgement and never crashes the server. */
const handle = (fn) => async (payload, ack) => {
  const reply = typeof ack === 'function' ? ack : () => {};
  try {
    reply({ ok: true, ...(await fn(payload || {})) });
  } catch (e) {
    reply({ ok: false, error: e.status && e.status < 500 ? e.message : 'Something went wrong' });
    if (!e.status || e.status >= 500) console.error('[socket]', e);
  }
};

module.exports = (io) => {
  io.on('connection', (socket) => {
    const user = socket.data.user;
    socket.join(svc.userRoom(user.id));

    // Student enters the lobby / live room after joining by code (membership is verified)
    socket.on('competition:enter', handle(async ({ competitionId }) => {
      if (user.role !== 'student') throw Object.assign(new Error('Only students can join as players'), { status: 403 });
      const rt = await svc.requireRuntime(String(competitionId));
      if (!rt.participants.has(user.id)) throw Object.assign(new Error('Join this competition with its code first'), { status: 403 });
      socket.join(svc.room(rt.id));
      socket.data.compId = rt.id;
      svc.attachConnection(rt, user.id);
      return { state: svc.buildState(rt, user.id, 'student') };
    }));

    // Teacher opens the host console for a competition they own
    socket.on('host:join', handle(async ({ competitionId }) => {
      const rt = await svc.requireRuntime(String(competitionId));
      if (user.role !== 'teacher' || rt.hostId !== user.id) throw Object.assign(new Error('You are not the host of this competition'), { status: 403 });
      socket.join(svc.room(rt.id));
      socket.join(svc.hostRoom(rt.id));
      return { state: svc.buildState(rt, user.id, 'teacher') };
    }));

    // Re-sync after a reconnect or refresh (server time stays authoritative)
    socket.on('competition:sync', handle(async ({ competitionId }) => {
      const rt = await svc.requireRuntime(String(competitionId));
      const isHost = user.role === 'teacher' && rt.hostId === user.id;
      if (!isHost && !rt.participants.has(user.id)) throw Object.assign(new Error('Not allowed'), { status: 403 });
      if (!socket.rooms.has(svc.room(rt.id))) socket.join(svc.room(rt.id));
      if (isHost && !socket.rooms.has(svc.hostRoom(rt.id))) socket.join(svc.hostRoom(rt.id));
      if (!isHost && socket.data.compId !== rt.id) {
        socket.data.compId = rt.id;
        svc.attachConnection(rt, user.id);
      }
      return { state: svc.buildState(rt, user.id, isHost ? 'teacher' : 'student') };
    }));

    const hostAction = (name, fn) =>
      socket.on(name, handle(async ({ competitionId }) => {
        if (user.role !== 'teacher') throw Object.assign(new Error('Teachers only'), { status: 403 });
        const rt = await svc.requireRuntime(String(competitionId));
        await fn(rt, user.id);
        return {};
      }));
    hostAction('host:start', svc.start);
    hostAction('host:skip', svc.skip);
    hostAction('host:next', svc.next);
    hostAction('host:end', svc.endNow);
    hostAction('host:cancel', svc.cancel);

    // Hot path: kept as light as possible
    socket.on('answer:submit', async (payload, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {};
      try {
        if (user.role !== 'student') return reply({ ok: false, status: 'rejected', reason: 'role', message: 'Only students can answer' });
        const { competitionId, questionIndex, option } = payload || {};
        const rt = await svc.getRuntime(String(competitionId));
        if (!rt) return reply({ ok: false, status: 'rejected', reason: 'not_found', message: 'Competition not found' });
        const result = svc.recordAnswer(rt, user.id, questionIndex, option);
        if (result.ok) svc.markProgress(rt);
        reply(result);
      } catch (e) {
        console.error('[socket] answer failed', e);
        reply({ ok: false, status: 'rejected', reason: 'error', message: 'Could not record your answer' });
      }
    });

    socket.on('disconnect', async () => {
      const id = socket.data.compId;
      if (!id) return;
      const rt = await svc.getRuntime(id).catch(() => null);
      if (rt) svc.detachConnection(rt, user.id);
    });
  });
};
