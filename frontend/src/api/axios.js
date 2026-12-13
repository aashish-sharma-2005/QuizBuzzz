import axios from 'axios';

export const TOKEN_KEY = 'qb_token';
const base = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

const api = axios.create({ baseURL: `${base}/api`, timeout: 15000 });

api.interceptors.request.use((cfg) => {
  const t = localStorage.getItem(TOKEN_KEY);
  if (t) cfg.headers.Authorization = `Bearer ${t}`;
  return cfg;
});

api.interceptors.response.use(
  (r) => r,
  (err) => {
    // Expired / invalid session: send the person back to log in
    if (err.response?.status === 401 && !err.config.url.startsWith('/auth/login') && !err.config.url.startsWith('/auth/register')) {
      localStorage.removeItem(TOKEN_KEY);
      window.dispatchEvent(new Event('qb:logout'));
    }
    return Promise.reject(err);
  }
);

// Friendly message from any failed request
export const errMsg = (e, fallback = 'Something went wrong. Please try again') =>
  e?.response?.data?.message || (e?.code === 'ECONNABORTED' ? 'The server took too long to respond' : e?.message === 'Network Error' ? 'Cannot reach the server. Check your connection' : fallback);

export default api;
