/**
 * Simulates a full competition with N students over real HTTP + WebSocket connections.
 *   node scripts/loadtest.js --students 500 --questions 3 --url http://localhost:5000
 * Tip: start the server with QUESTION_DURATION_MS=10000 BREAK_MS=2000 BCRYPT_ROUNDS=4 for a quick run.
 */
const { io } = require('socket.io-client');

const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > -1 ? process.argv[i + 1] : def; };
const URL = arg('url', 'http://localhost:5000');
const N = Number(arg('students', 500));
const QN = Number(arg('questions', 3));
const RUN = Date.now().toString(36);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pct = (arr, p) => (arr.length ? [...arr].sort((a, b) => a - b)[Math.min(arr.length - 1, Math.floor(arr.length * p))] : 0);

async function api(path, { method = 'GET', body, token } = {}) {
  const res = await fetch(URL + '/api' + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${data.message || ''}`);
  return data;
}

async function pool(items, limit, fn) {
  const out = []; let i = 0;
  await Promise.all(Array.from({ length: limit }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); } }));
  return out;
}

const connect = (token) => new Promise((resolve, reject) => {
  const s = io(URL, { auth: { token }, transports: ['websocket'], reconnection: false });
  s.on('connect', () => resolve(s));
  s.on('connect_error', reject);
});
const emit = (s, ev, p) => new Promise((resolve) => s.emit(ev, p, resolve));

(async () => {
  console.log(`\nQuizBuzz load test: ${N} students, ${QN} questions -> ${URL}\n`);
  let t = Date.now();
  const teacher = await api('/auth/register', { method: 'POST', body: { name: 'Load Teacher', email: `t-${RUN}@load.test`, password: 'secret12', role: 'teacher', teacherCode: process.env.TEACHER_SIGNUP_CODE } });
  const students = await pool([...Array(N).keys()], 40, async (i) => {
    const r = await api('/auth/register', { method: 'POST', body: { name: `Student ${i + 1}`, email: `s${i}-${RUN}@load.test`, password: 'secret12', role: 'student' } });
    return { name: `Student ${i + 1}`, token: r.token, id: r.user.id, i };
  });
  console.log(`registered ${N} students in ${((Date.now() - t) / 1000).toFixed(1)}s`);

  // quiz
  const tk = teacher.token;
  const { quiz } = await api('/quizzes', { method: 'POST', token: tk, body: { title: `Load quiz ${RUN}`, description: 'generated' } });
  const { section } = await api(`/quizzes/${quiz._id}/sections`, { method: 'POST', token: tk, body: { title: 'All questions' } });
  for (let q = 0; q < QN; q++) {
    await api(`/sections/${section._id}/questions`, { method: 'POST', token: tk, body: { questionText: `Question number ${q + 1}?`, options: ['A', 'B', 'C', 'D'], correctOption: q % 4 } });
  }
  await api(`/quizzes/${quiz._id}/publish`, { method: 'POST', token: tk });
  const { competition } = await api('/competitions', { method: 'POST', token: tk, body: { quizId: quiz._id } });
  console.log(`competition code ${competition.joinCode}`);

  // everyone joins at once
  t = Date.now();
  await pool(students, 100, (s) => api('/competitions/join', { method: 'POST', token: s.token, body: { code: competition.joinCode } }));
  console.log(`${N} REST joins in ${Date.now() - t}ms`);
  t = Date.now();
  await pool(students, 100, async (s) => { s.sock = await connect(s.token); const r = await emit(s.sock, 'competition:enter', { competitionId: competition._id }); if (!r.ok) throw new Error(r.error); });
  console.log(`${N} sockets connected + entered lobby in ${Date.now() - t}ms`);

  const host = await connect(tk);
  const hs = await emit(host, 'host:join', { competitionId: competition._id });
  console.log(`host sees ${hs.state.participantCount} participants in lobby`);

  // per-question bookkeeping
  const stats = []; let questionsDone = 0; let lastTotals = null;
  const finished = new Promise((resolve) => {
    host.on('competition:completed', (d) => { lastTotals = d; resolve(); });
  });
  for (const s of students) {
    s.got = 0; s.badCorrectLeak = false;
    s.sock.on('question:open', async (q) => {
      if (JSON.stringify(q).includes('correct')) s.badCorrectLeak = true; // answer key must never be in payload
      s.got++;
      await sleep(Math.random() * 3000);
      const t0 = Date.now();
      const ack = await emit(s.sock, 'answer:submit', { competitionId: competition._id, questionIndex: q.index, option: Math.floor(Math.random() * 4) });
      (stats[q.index] ||= { acks: [], accepted: 0, rejected: 0 }).acks.push(Date.now() - t0);
      ack.status === 'accepted' ? stats[q.index].accepted++ : stats[q.index].rejected++;
      if (s.i === 0 && q.index === 0) { // duplicate + late probes from one student
        const dup = await emit(s.sock, 'answer:submit', { competitionId: competition._id, questionIndex: q.index, option: 1 });
        console.log(`duplicate probe -> ${dup.reason}`);
      }
    });
  }
  host.on('question:closed', (d) => { questionsDone++; console.log(`Q${d.index + 1} closed: ${d.answeredCount}/${d.participantCount} answered, counts=${d.counts}`); });

  console.log('starting competition...');
  const t0 = Date.now();
  const st = await emit(host, 'host:start', { competitionId: competition._id });
  if (!st.ok) throw new Error(st.error);
  await finished;
  console.log(`\ncompetition finished in ${((Date.now() - t0) / 1000).toFixed(1)}s`);

  // report
  let ok = true;
  stats.forEach((s, i) => {
    console.log(`Q${i + 1}: accepted ${s.accepted}, rejected ${s.rejected}, ack latency p50=${pct(s.acks, 0.5)}ms p95=${pct(s.acks, 0.95)}ms max=${Math.max(...s.acks)}ms`);
    if (s.accepted !== N) ok = false;
  });
  const gotAll = students.every((s) => s.got === QN);
  const leaks = students.some((s) => s.badCorrectLeak);
  console.log(`all students received every question: ${gotAll}`);
  console.log(`answer key leaked in a live payload: ${leaks}`);
  console.log(`top 3: ${lastTotals.leaderboard.slice(0, 3).map((p) => `${p.rank}. ${p.name} ${p.score}pts`).join(' | ')}`);
  const mine = await api('/results/me', { token: students[0].token });
  const res = await api(`/results/competition/${competition._id}`, { token: tk });
  console.log(`DB check: ${res.standings.length} result rows, student 1 history rows: ${mine.results.length}`);
  const total = res.questionStats.reduce((a, q) => a + q.answered, 0);
  console.log(`DB answers stored: ${total} (expected ${N * QN})`);
  console.log(ok && gotAll && !leaks && total === N * QN ? '\nPASS' : '\nFAIL');
  const mem = process.memoryUsage(); console.log(`(client RSS ${(mem.rss / 1048576).toFixed(0)}MB)`);
  students.forEach((s) => s.sock.close()); host.close();
  process.exit(ok && gotAll && !leaks && total === N * QN ? 0 : 1);
})().catch((e) => { console.error('load test crashed:', e.message); process.exit(1); });
