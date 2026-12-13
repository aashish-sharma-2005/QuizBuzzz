const http = require('http');
const mongoose = require('mongoose');
const env = require('./config/env');
const connectDB = require('./config/db');
const { initSocket } = require('./config/socket');
const app = require('./app');

// bcrypt runs on the libuv thread pool; give it more threads so a burst of logins does not queue
process.env.UV_THREADPOOL_SIZE = process.env.UV_THREADPOOL_SIZE || '16';

async function main() {
  require('./models/User'); require('./models/Quiz'); require('./models/Section'); require('./models/Question');
  require('./models/Competition'); require('./models/Participant'); require('./models/Answer'); require('./models/Result');
  await connectDB();

  const server = http.createServer(app);
  server.keepAliveTimeout = 65000;
  initSocket(server);
  await require('./services/competition.service').recoverRunning();

  server.listen(env.PORT, () => console.log(`[server] QuizBuzz API + sockets on :${env.PORT} (${env.isProd ? 'production' : 'development'})`));

  const shutdown = (sig) => {
    console.log(`[server] ${sig} received, shutting down`);
    server.close(() => mongoose.connection.close(false).then(() => process.exit(0)));
    setTimeout(() => process.exit(0), 8000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((e) => { console.error('[server] failed to start', e); process.exit(1); });
