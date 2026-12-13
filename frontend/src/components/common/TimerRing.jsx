import { useEffect, useState } from 'react';

/** Display-only countdown. The server decides when the question really closes. */
export default function TimerRing({ endsAt, durationMs, now, light = false }) {
  const [left, setLeft] = useState(() => Math.max(0, endsAt - now()));
  useEffect(() => {
    const t = setInterval(() => setLeft(Math.max(0, endsAt - now())), 100);
    setLeft(Math.max(0, endsAt - now()));
    return () => clearInterval(t);
  }, [endsAt, now]);
  const R = 38, C = 2 * Math.PI * R;
  const frac = Math.min(1, left / durationMs);
  const secs = Math.ceil(left / 1000);
  return (
    <div className={`ring ${light ? 'light' : ''} ${secs <= 5 ? 'danger' : secs <= 10 ? 'warn' : ''}`} role="timer" aria-label={`${secs} seconds left`}>
      <svg viewBox="0 0 90 90"><circle className="track" cx="45" cy="45" r={R} /><circle className="prog" cx="45" cy="45" r={R} strokeDasharray={C} strokeDashoffset={C * (1 - frac)} /></svg>
      <b>{secs}</b>
    </div>
  );
}

export function useCountdown(targetMs, now) {
  const [s, setS] = useState(0);
  useEffect(() => {
    if (!targetMs) return undefined;
    const tick = () => setS(Math.max(0, Math.ceil((targetMs - now()) / 1000)));
    tick();
    const t = setInterval(tick, 200);
    return () => clearInterval(t);
  }, [targetMs, now]);
  return s;
}
