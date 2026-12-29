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

  const opts = { method, headers, credentials: 'same-origin' };
  if (body && method !== 'GET') opts.body = JSON.stringify(body);

  const res  = await fetch(API_BASE + '?action=' + action, opts);
  const rawText = await res.text();
  let data;
  try {
    data = JSON.parse(rawText);
  } catch {
    const isAntiBot = /__test|aes\.js|slowAES|toNumbers\(/i.test(rawText);
    return {
      ok: false,
      success: false,
      status: res.status,
      message: isAntiBot
        ? 'Sesi keamanan hosting belum aktif. Silakan muat ulang (refresh) halaman lalu coba lagi.'
        : `Server mengembalikan respons yang bukan JSON (HTTP ${res.status}).`,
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

// ── Browser-side n8n webhook helper (production / InfinityFree fallback) ──
function fireN8nWebhook(path, payload) {
  const base = (typeof window !== 'undefined' && window.NUSA_N8N_WEBHOOK_BASE)
    ? String(window.NUSA_N8N_WEBHOOK_BASE).trim().replace(/\/+$/, '')
    : '';
  if (!base || !path) return;
  try {
    fetch(base + '/' + String(path).replace(/^\/+/, ''), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'ngrok-skip-browser-warning': 'true',
      },
      body: JSON.stringify(payload),
    }).catch(() => {});
  } catch { /* ignore */ }
}

// ── AUTH API ──────────────────────────────────────────────────
const AuthAPI = {
  async register(payload) {
    const r = await apiCall('register', 'POST', payload);
    if (r.ok && r.data && r.data.token) {
      TokenStore.set(r.data.token);
      TokenStore.setUser(r.data);
      fireN8nWebhook('register', {
        email: r.data.email || payload.email || '',
        umkm_name: r.data.umkm_name || payload.umkm_name || 'Mitra UMKM',
        sektor: r.data.sektor || payload.sektor || '',
        lokasi: r.data.lokasi || payload.lokasi || '',
        role: r.data.role || payload.role || 'owner',
        id_umkm: r.data.id_umkm || '',
      });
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
    const r = await apiCall('submit', 'POST', answers);
    if (r.ok && r.data) {
      const u = TokenStore.getUser() || {};
      const scores = r.data.scores || {};
      const comp = r.data.composite || {};
      const factorScores = {};
      ['INS', 'OV', 'LDI', 'WEQ', 'OPS', 'ECT'].forEach(k => {
        const s = scores[k];
        if (s && s.scoreOn5 != null) factorScores[k] = Number(s.scoreOn5);
        else if (s && s.normScore != null) factorScores[k] = Math.round(Number(s.normScore) * 500) / 100;
        else factorScores[k] = null;
      });
      const evalRes = r.data.evaluation_result || null;
      const email = u.email || '';
      if (email) {
        fireN8nWebhook('evaluate', {
          email,
          recipients: [email],
          umkm_name: u.umkm_name || 'UMKM',
          id_umkm: u.id_umkm || '',
          lokasi: u.lokasi || '',
          sektor: u.sektor || '',
          period_name: 'Evaluasi Terbaru',
          score_on_5: evalRes ? evalRes.score_on_5 : (comp.scoreOn5 != null ? Math.round(Number(comp.scoreOn5) * 100) / 100 : null),
          health_category: evalRes ? evalRes.health_category : (comp.category || 'Belum dievaluasi'),
          respondent_count: evalRes ? evalRes.respondent_count : 1,
          factor_scores: factorScores,
          is_preliminary: !evalRes,
        });
      }
    }
    return r;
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
    const r = await apiCall('create_invite', 'POST', { lifetime_days, invited_email });
    if (r.ok && r.data && r.data.invited_email) {
      const u = TokenStore.getUser() || {};
      const code = r.data.invite_code || '';
      const magicLink = location.origin + location.pathname + '?invite=' + encodeURIComponent(code) + '#register';
      fireN8nWebhook('invite-pegawai-v2', {
        email: r.data.invited_email,
        nama_umkm: r.data.umkm_name || u.umkm_name || 'UMKM',
        kode_undangan: code,
        email_pengundang: u.email || '',
        lifetime_days: r.data.lifetime_days || lifetime_days,
        expires_at: r.data.expires_at || '-',
        magic_link: magicLink,
      });
    }
    return r;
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
