import { Link } from 'react-router-dom';

export const Bolt = () => (
  <svg viewBox="0 0 24 24" fill="#1a1646" aria-hidden="true"><path d="M13.2 2 4.5 13.4h6L9.4 22l9.1-12h-6z" /></svg>
);

export default function Logo({ to = '/', dark = false }) {
  return (
    <Link to={to} className={`logo ${dark ? 'dark' : ''}`} aria-label="QuizBuzz home">
      <span className="logo-mark"><Bolt /></span>
      QuizBuzz
    </Link>
  );
}
