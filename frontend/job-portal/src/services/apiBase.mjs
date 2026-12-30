// Accept a bare host from a hosting dashboard, an absolute URL, or a
// same-origin proxy path. Never interpret a remote host as an SPA route.
export function apiBase(value) {
  const raw = value?.trim().replace(/\/+$/, '');
  if (!raw) return 'http://localhost:5000/api';
  if (/^\/(?!\/)/.test(raw)) return raw;
  const local = /^(localhost|127\.0\.0\.1)(?=[:/]|$)/i.test(raw);
  const prefix = local ? 'http://' : 'https://';
  const url = new URL(/^https?:\/\//i.test(raw) ? raw : prefix + raw);
  if (url.pathname === '/') url.pathname = '/api';
  return url.href;
}
