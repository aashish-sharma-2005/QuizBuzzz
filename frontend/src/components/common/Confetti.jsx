import { useMemo } from 'react';

const COLORS = ['#ffc21a', '#ff5468', '#3e7bff', '#12b886', '#7a5cfa', '#ff6fb1'];
export default function Confetti({ count = 46 }) {
  const bits = useMemo(() => Array.from({ length: count }, (_, i) => ({
    left: Math.random() * 100, delay: Math.random() * 4, dur: 3 + Math.random() * 3, color: COLORS[i % COLORS.length],
  })), [count]);
  return (
    <div className="confetti" aria-hidden="true">
      {bits.map((b, i) => <i key={i} style={{ left: `${b.left}%`, background: b.color, animationDelay: `${b.delay}s`, animationDuration: `${b.dur}s` }} />)}
    </div>
  );
}
