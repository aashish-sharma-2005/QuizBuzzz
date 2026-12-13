# QuizBuzz

Live quiz competitions for classrooms. Teachers build quizzes (sections + multiple-choice questions) and host a
competition; students join with a 6-character code and race the clock. Speed decides the points, a leaderboard
updates after every question, and results are saved.

**Stack:** React 18 + Vite · Node.js + Express · Socket.IO · MongoDB (Mongoose) · JWT auth

## What was tested

| Check | Result |
|---|---|
| **500 simultaneous students**, 3 questions, real WebSocket clients (`npm run loadtest`) | All 500 joined, every answer accepted, answer acknowledgement p95 well under 50 ms, all 1,500 answers persisted, correct answer never sent before a question closed. Server used ~140 MB RAM. |
| 7 automated integration tests (`npm test`) | Auth and roles, quiz validation, join codes, unauthenticated sockets rejected, late and duplicate answers rejected, scoring order, reconnect mid-question, **server restart during a live game**, results and reports |
| Browser run-through (teacher on desktop, student on phone) | No console errors |

## Quick start (local)

Requires Node 18+ and MongoDB (local or Atlas).

```bash
npm run install:all
cp backend/.env.example backend/.env       # then edit MONGO_URI / JWT_SECRET
npm run seed                               # optional: demo accounts + a ready quiz (password demo1234)
npm run dev:api                            # terminal 1 -> http://localhost:5000
npm run dev:web                            # terminal 2 -> http://localhost:5173
```

Demo logins after seeding: `teacher@quizbuzz.demo` and `student@quizbuzz.demo`, password `demo1234`.

## Deploy (live)

The simplest setup is **one service** that serves the API, the WebSockets and the built React app.

### Option A - Docker on any VPS (recommended for 500 users)
```bash
echo "JWT_SECRET=$(openssl rand -hex 48)" > .env
echo "CLIENT_URL=https://quiz.yourschool.com" >> .env
echo "TEACHER_SIGNUP_CODE=choose-a-secret" >> .env
docker compose up -d --build
```
Put Caddy or Nginx with HTTPS in front. Nginx must pass WebSocket upgrades:
```nginx
location / {
  proxy_pass http://127.0.0.1:5000;
  proxy_http_version 1.1;
  proxy_set_header Upgrade $http_upgrade;
  proxy_set_header Connection "upgrade";
  proxy_set_header Host $host;
  proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  proxy_read_timeout 120s;
}
```
Raise the file-descriptor limit for 500+ sockets (`ulimit -n 65535`, or `LimitNOFILE=65535` in systemd; Docker defaults are fine).

### Option B - Render / Railway + MongoDB Atlas
Use `render.yaml` (Render blueprint) or deploy the `Dockerfile` on Railway. Create a free MongoDB Atlas cluster, allow
the host's IP, and set `MONGO_URI`, `JWT_SECRET`, `CLIENT_URL`. Pick a plan with **>= 1 GB RAM and 1 vCPU** and keep it
awake (free tiers that sleep will drop live games).

### Option C - Frontend separate (Vercel / Netlify)
Build `frontend` with `VITE_API_URL=https://api.yourdomain.com` and set the backend's `CLIENT_URL` to the frontend URL.

## Environment variables (backend)

| Variable | Purpose | Default |
|---|---|---|
| `MONGO_URI` | MongoDB connection string | local |
| `JWT_SECRET` | **Required in production** (24+ random chars) | dev only |
| `CLIENT_URL` | Allowed frontend origin(s), comma separated | `http://localhost:5173` |
| `TEACHER_SIGNUP_CODE` | If set, teachers must enter it to register (stops students making teacher accounts) | off |
| `SERVE_CLIENT` | Serve `frontend/dist` from the backend | `false` (`true` in Docker) |
| `QUESTION_DURATION_MS` | Time per question | `30000` |
| `BREAK_MS` | Pause on the results screen between questions | `8000` |
| `BCRYPT_ROUNDS` | Password hashing cost | `10` |

## How a game works

1. Teacher publishes a quiz and presses **Host live**: a unique join code is created.
2. Students enter the code; they appear in the lobby (teacher sees everyone live).
3. Teacher presses **Start**. A 4-second countdown, then each question opens for everyone at the same moment.
4. The **server clock** decides the deadline. Late answers are rejected, one answer per student, order is recorded on the server.
5. When time is up (or the teacher closes it) the correct answer, answer distribution, points and the top-10 leaderboard are sent.
6. After the last question, final standings are saved to MongoDB and shown with a podium.

**Scoring** (single file: `backend/src/services/scoring.service.js`): fastest correct = 10, second = 8, third = 6, other
correct = 5, wrong or no answer = 0. Ties are broken by correct answers, then lower total response time.

## Design decisions worth knowing

- **Built for one server process.** The live question lives in memory so answers are acknowledged in ~1 ms, and a single
  Node process comfortably serves 500+ sockets. Answers are batch-written to MongoDB, and `recoverRunning()` rebuilds
  a live game after a crash or deploy. Do **not** run several replicas of the API: a competition must live on one instance.
  (To go beyond a few thousand players, add the Socket.IO Redis adapter and route each competition to one node.)
- **Answer key never leaves the server** until a question closes.
- **Quiz snapshot:** questions are frozen when a game starts, so edits cannot change a live game. Quizzes with a running game are locked.
- **Rate limits** are per IP and generous (2,000 / 15 min) because a whole school shares one IP.
- JWT is stored in `localStorage`; all inputs are validated with Zod; Helmet and CORS are enabled.

## Project structure

```
backend/
  src/config      env, database, socket.io setup + auth
  src/models      User, Quiz, Section, Question, Competition, Participant, Answer, Result
  src/controllers REST handlers      src/routes  API routes
  src/services    competition engine, scoring rules, answer recording
  src/sockets     real-time event handlers
  scripts         seed.js, loadtest.js      tests  integration tests
frontend/
  src/styles      one shared design system (teacher + student)
  src/pages       teacher/ and student/ screens
  src/components  layouts, option grid, leaderboard, timer ...
  src/hooks       useCompetition (live socket state machine)
```

## API summary

`POST /api/auth/register|login|logout`, `GET /api/auth/me` ·
`/api/quizzes` (CRUD, `/:id/publish`, `/:id/unpublish`) · `/api/sections`, `/api/questions` ·
`POST /api/competitions`, `POST /api/competitions/join`, `GET /api/competitions` ·
`GET /api/results/me`, `/api/results/me/:id`, `/api/results/competition/:id` (+ `/csv`) ·
`GET /api/health`

Socket events - student: `competition:enter`, `answer:submit`, `competition:sync`; host: `host:join`, `host:start`,
`host:skip`, `host:next`, `host:end`, `host:cancel`; server pushes: `lobby:update`, `competition:started`,
`question:open`, `question:closed`, `answer:result`, `competition:completed`, `me:final`.

## Before your first real event

1. Run `npm run loadtest -- --students 500` against your deployed URL (start the server with a short
   `QUESTION_DURATION_MS` for a quick test).
2. Set `TEACHER_SIGNUP_CODE` and a strong `JWT_SECRET`; use HTTPS.
3. Turn on automatic MongoDB backups (Atlas does this).
4. Have students join the lobby 2-3 minutes early; a refresh or dropped connection re-syncs automatically.
