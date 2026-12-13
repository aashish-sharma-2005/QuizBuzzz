import { io } from 'socket.io-client';
import { TOKEN_KEY } from '../api/axios';

const url = (import.meta.env.VITE_SOCKET_URL || import.meta.env.VITE_API_URL || '').replace(/\/$/, '') || undefined;

// One socket per live screen. Websocket first (lowest latency), long-polling only as a fallback.
export function createSocket() {
  return io(url, {
    auth: (cb) => cb({ token: localStorage.getItem(TOKEN_KEY) }),
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionDelay: 400,
    reconnectionDelayMax: 3000,
    randomizationFactor: 0.8, // spreads reconnects so 500 phones do not hit at once
  });
}

export const emitAck = (socket, event, payload, timeout = 8000) =>
  new Promise((resolve) => {
    let done = false;
    const t = setTimeout(() => { if (!done) { done = true; resolve({ ok: false, error: 'No response from the server' }); } }, timeout);
    socket.emit(event, payload, (res) => { if (!done) { done = true; clearTimeout(t); resolve(res || { ok: false }); } });
  });
