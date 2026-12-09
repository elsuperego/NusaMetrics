/**
 * NusaMetrics — Frontend API Client
 * File ini WAJIB ada. Berisi semua komunikasi ke backend PHP.
 */

const _configuredApiBase = (typeof window !== 'undefined' && window.NUSA_API_BASE)
  ? String(window.NUSA_API_BASE).trim()
  : '';
const API_BASE = _configuredApiBase
  ? new URL(_configuredApiBase, window.location.href).href
  : new URL('../../backend/api.php', document.currentScript.src).href;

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
  let data;
  try {
    data = await res.json();
  } catch {
    return {
      ok: false,
      success: false,
      status: res.status,
      message: `Server mengembalikan respons yang bukan JSON (HTTP ${res.status}).`,
      data: null,
    };
  }
  const actionName = String(action).split('&')[0];
  const publicActions = ['login', 'register', 'umkm_owners', 'umkm_detail', 'validate_invite'];
  if (res.status === 401 && !publicActions.includes(actionName)) {
    TokenStore.clear();
    TokenStore.clearUser();
    window.dispatchEvent(new Event('nusa:auth-expired'));
  }
  return { ok: res.ok && data.success === true, status: res.status, ...data };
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
  },
  async getStatus() {
    return apiCall('submission_status');
  },
  async resendEmail() {
    return apiCall('resend_evaluation_email', 'POST', {});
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
  async getUmkmOwners() { return apiCall('umkm_owners'); },
  async getFactorAverages() { return apiCall('factor_averages'); },
  async getMe()  { return apiCall('me'); },
  // Ringkasan "UMKM Saya" (owner + pegawai dalam satu UMKM)
  async getMySummary() { return apiCall('my_summary'); },
  async getMyUmkm()    { return apiCall('my_umkm'); },
  async getLeaderboard() { return apiCall('leaderboard'); },
  async getPeriodHistory() { return apiCall('period_history'); },
  async createPeriod({ period_name, min_employee_responses = 1 }) {
    return apiCall('create_period', 'POST', { period_name, min_employee_responses });
  },
  async closePeriod(period_id) {
    return apiCall('close_period', 'POST', { period_id });
  },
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

// ── INVITE API (kode undangan NUSA-XXXXX) ─────────────────────
const InviteAPI = {
  // Owner: buat kode undangan baru
  async create({ lifetime_days = 7, invited_email = null } = {}) {
    return apiCall('create_invite', 'POST', { lifetime_days, invited_email });
  },
  // Public: validasi kode real-time (pegawai saat register)
  async validate(code) {
    return apiCall('validate_invite', 'POST', { invite_code: code });
  },
  // Owner: daftar riwayat undangan
  async list() {
    return apiCall('list_invites');
  },
  // Owner: cabut undangan aktif
  async revoke(invite_id) {
    return apiCall('revoke_invite', 'POST', { invite_id });
  },
};
