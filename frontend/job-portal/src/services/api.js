import { publicBoard } from './publicBoard';
import axios from 'axios';
import { apiBase } from './apiBase.mjs';

// Use the bearer fallback only for deployments on unrelated sites that
// cannot share a first-party cookie. The default stores no credential in JS.
export const cookieMode = import.meta.env.VITE_AUTH_MODE !== 'bearer';
const marker = 'workflow-session';
localStorage.removeItem('token');
export function readSession() {
  if (publicBoard) return null;
  return cookieMode ? localStorage.getItem(marker) : sessionStorage.getItem(marker);
}
export function writeSession(value) {
  const storage = cookieMode ? localStorage : sessionStorage;
  if (value) storage.setItem(marker, value);
  else storage.removeItem(marker);
}
export function syncTabs(event) {
  if (cookieMode && (event.key === marker || event.key === null)) window.location.reload();
}
const API = axios.create({
  baseURL: apiBase(import.meta.env.VITE_API_URL),
  timeout: 20000,
  withCredentials: cookieMode,
});
API.interceptors.request.use((req) => {
  if (req.publicRead) {
    req.withCredentials = false;
    return req;
  }
  req.session = readSession();
  if (cookieMode) req.headers['X-Session-Mode'] = 'cookie';
  else if (req.session) req.headers.Authorization = 'Bearer ' + req.session;
  return req;
});
// Hosting platforms sometimes rewrite unknown API paths to index.html with HTTP 200.
API.interceptors.response.use((response) => {
  if (response.status !== 204 && (!response.data || typeof response.data !== 'object')) {
    throw new Error('Unexpected API response');
  }
  return response;
});
export default API;
