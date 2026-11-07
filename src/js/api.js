/**
 * StatUMKM — Frontend API Client
 * File ini WAJIB ada. Berisi semua komunikasi ke backend PHP.
 */

const API_BASE = new URL('../../backend/api.php', document.currentScript.src).href;

// ── Token & user storage ──────────────────────────────────────
const TokenStore = {
  get()       { return localStorage.getItem('nexa_token'); },
  set(t)      { localStorage.setItem('nexa_token', t); },
  clear()     { localStorage.removeItem('nexa_token'); },
  getUser()   { try { return JSON.parse(localStorage.getItem('nexa_user') || 'null'); } catch { return null; } },
  setUser(u)  { localStorage.setItem('nexa_user', JSON.stringify(u)); },
  clearUser() { localStorage.removeItem('nexa_user'); },
};

// ── Base HTTP wrapper ─────────────────────────────────────────
async function apiCall(action, method = 'GET', body = null) {
  const headers = { 'Content-Type': 'application/json' };
  const token = TokenStore.get();
  if (token) headers['Authorization'] = 'Bearer ' + token;

  const opts = { method, headers };
  if (body && method !== 'GET') opts.body = JSON.stringify(body);

  const res  = await fetch(API_BASE + '?action=' + action, opts);
  const data = await res.json();
  return { ok: res.ok && data.success, status: res.status, ...data };
}

// ── AUTH API ──────────────────────────────────────────────────
const AuthAPI = {
  async register(payload) {
    const r = await apiCall('register', 'POST', payload);
    if (r.ok && r.data && r.data.token) {
      TokenStore.set(r.data.token);
      TokenStore.setUser(r.data);
    }
    return r;
  },

  async login(payload) {
    const r = await apiCall('login', 'POST', payload);
    if (r.ok && r.data && r.data.token) {
      TokenStore.set(r.data.token);
      TokenStore.setUser(r.data);
    }
    return r;
  },

  logout() {
    TokenStore.clear();
    TokenStore.clearUser();
  },

  async getUmkmOwners() {
    return apiCall('umkm_owners');
  },

  getUser()    { return TokenStore.getUser(); },
  isLoggedIn() { return !!TokenStore.get(); }
};

// ── FORM API ──────────────────────────────────────────────────
const FormAPI = {
  async submit(answers) {
    return apiCall('submit', 'POST', answers);
  }
};

// ── DASHBOARD API ─────────────────────────────────────────────
const DashboardAPI = {
  async getStats()   { return apiCall('dashboard'); },
  async getUmkmList(opts) {
    opts = opts || {};
    const limit  = opts.limit  || 15;
    const offset = opts.offset || 0;
    const search = opts.search || '';
    return apiCall('umkm_list&limit=' + limit + '&offset=' + offset + '&search=' + encodeURIComponent(search));
  },
  async getFactorAverages() { return apiCall('factor_averages'); },
  async getMe()  { return apiCall('me'); }
};

const NotificationAPI = {
  async list({ beforeId = null, limit = 20 } = {}) {
    const cursor = beforeId === null ? '' : '&before_id=' + encodeURIComponent(beforeId);
    return apiCall('notifications&limit=' + encodeURIComponent(limit) + cursor);
  },
  async markRead(payload) {
    return apiCall('notifications_read', 'POST', payload);
  }
};
