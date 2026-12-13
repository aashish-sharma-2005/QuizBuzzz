const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const env = require("./env");

let io = null;
const getIO = () => io;

function initSocket(httpServer) {
  io = new Server(httpServer, {
    cors: { origin: env.CLIENT_URLS, credentials: true },
    pingInterval: 20000,
    pingTimeout: 25000,
    maxHttpBufferSize: 1e5,
    perMessageDeflate: false, // saves CPU with hundreds of connections
  });

  // TC-20: unauthenticated sockets are rejected before any event is handled
  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth && socket.handshake.auth.token;
      if (!token) return next(new Error("Authentication required"));
      const p = jwt.verify(token, env.JWT_SECRET);
      socket.data.user = { id: String(p.id), role: p.role, name: p.name };
      next();
    } catch {
      next(new Error("Invalid or expired token"));
    }
  });

  require("../sockets/competition.socket")(io);
  return io;
}

module.exports = { initSocket, getIO };
