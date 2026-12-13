export const initials = (name = '?') => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || '?';
export const seconds = (ms) => (ms == null ? '-' : `${(ms / 1000).toFixed(1)}s`);
export const fmtDate = (d) => (d ? new Date(d).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '-');
export const ordinal = (n) => { const s = ['th', 'st', 'nd', 'rd']; const v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
export const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
export const joinUrl = (code) => `${window.location.origin}/join/${code}`;
