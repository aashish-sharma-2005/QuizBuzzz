export function Rank({ rank }) {
  return rank <= 3 ? <span className={`medal m${rank}`}>{rank}</span> : <span className="rk">{rank}</span>;
}

export default function Leaderboard({ rows = [], meId, dark = false, limit = 10 }) {
  if (!rows.length) return <p className="muted small center">Scores will appear after the first question</p>;
  return (
    <div className={`lb ${dark ? 'dark' : ''}`}>
      {rows.slice(0, limit).map((r) => (
        <div key={r.userId || r.name + r.rank} className={`lb-row ${r.userId && r.userId === meId ? 'me' : ''}`}>
          <Rank rank={r.rank} />
          <span className="nm">{r.name}{r.userId && r.userId === meId ? ' (you)' : ''}</span>
          <span className="sc">{r.score}</span>
        </div>
      ))}
    </div>
  );
}

export function Podium({ rows = [] }) {
  const by = (r) => rows.find((x) => x.rank === r) || rows[r - 1];
  const order = [by(2), by(1), by(3)];
  return (
    <div className="podium">
      {order.map((p, i) => p && (
        <div key={p.userId || i} className={`pod p${[2, 1, 3][i]}`}>
          <div className="nm">{p.name}</div>
          <div className="blk">{[2, 1, 3][i]}</div>
          <div className="small" style={{ opacity: 0.85, marginTop: 6, fontWeight: 700 }}>{p.score} pts</div>
        </div>
      ))}
    </div>
  );
}
