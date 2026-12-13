import { initials } from '../../utils/format';

const COLORS = ['#ffc21a', '#ff8fa0', '#8db4ff', '#6fe0bd', '#c3b0ff', '#ffb27a'];
export default function Avatar({ name, size = '' }) {
  const c = COLORS[[...(name || '?')].reduce((a, ch) => a + ch.charCodeAt(0), 0) % COLORS.length];
  return <span className={`avatar ${size}`} style={{ background: c }} aria-hidden="true">{initials(name)}</span>;
}
