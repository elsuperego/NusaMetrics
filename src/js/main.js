const AppState = {
  sidebarOpen: true,
  currentUser: null,
  sessionUserId: null,
  chartsInit: {},
  umkmData: [],
  filteredData: [],
  currentPage: 1,
  pageSize: 6,
  activeFilter: 'semua',
  search: '',
  page: 'home',
  dashboardStats: null,
  factorAverages: null,
  categoryCounts: [],
  factorStddev: null,
  listStatus: 'idle',
  statsStatus: 'idle',
  profileStatus: 'idle',
  listError: '',
  statsError: '',
  profileError: '',
  notifications: { rows: [], unread: null, status: 'idle', cursor: null, error: '', marking: false },
  mySummary: null,
  mySummaryStatus: 'idle',
  mySummaryError: '',
  myScoped: false,
  leaderboardRows: [],
  leaderboardMeta: null,
  leaderboardStatus: 'idle',
  umkmSortDir: 'desc',
  myUmkmData: null,
  lastSubmittedHealth: null,
  periodHistoryRows: [],
  helpInited: false,
  get totalUmkm() { return this.umkmData.length; },
};

const FACTORS = [
  { key: 'ins', label: 'Sumber Daya (INS)' },
  { key: 'ldi', label: 'Kepemimpinan (LDI)' },
  { key: 'weq', label: 'Proses (WEQ)' },
  { key: 'ov', label: 'Budaya (OV)' },
  { key: 'ops', label: 'Inovasi (OPS)' },
  { key: 'ect', label: 'Eksternal (ECT)' },
];
const CHARTS = { donutChart: 'donutChartInst', barChart: 'barChartInst', spiderChart: 'spiderChartInst', histChart: 'histChartInst' };
let dashboardEpoch = 0;
let dashboardToken = null;
let initPromise = null;
let mockDataLoaded = false;
let currentUserUMKM = null;
let requests = {};
let notificationVersion = 0;
let navigationVersion = 0;

const _pageOriginalHtml = {};

function renderPageLoadingState(pageEl, title = 'Memuat data...', subtitle = 'Menyiapkan data dan grafik terbaru.') {
  if (!pageEl) return;
  // Save original content once so we can restore it after the load finishes.
  if (!_pageOriginalHtml[pageEl.id]) _pageOriginalHtml[pageEl.id] = pageEl.innerHTML;
  pageEl.innerHTML = `
    <div class="summary-loading-state" role="status" aria-live="polite" aria-busy="true">
      <span class="summary-loading-spinner" aria-hidden="true"></span>
      <span><strong>${escapeHtml(title)}</strong><small>${escapeHtml(subtitle)}</small></span>
    </div>`;
}

function restorePageContent(pageEl) {
  if (!pageEl) return;
  // Canvas lama yang terhapus di bawah ini masih dipegang instance Chart.js.
  // Runtuhkan dulu supaya tidak bocor, dan chart dibuat ulang setelah restore.
  if (typeof Chart !== 'undefined') {
    pageEl.querySelectorAll('canvas').forEach(c => {
      const inst = Chart.getChart(c);
      if (inst) inst.destroy();
    });
  }
  const saved = _pageOriginalHtml[pageEl.id];
  if (saved) {
    pageEl.innerHTML = saved;
  }
}

/* =====================================================================
   LOAD MOCK DATA — fallback ketika backend tidak tersedia / offline.
   Digunakan oleh ensurePageDataReady() dan render halaman agar tidak ada
   tampilan kosong (- / 0 / undefined) saat data API gagal dimuat.
   ===================================================================== */
async function loadMockData() {
  if (mockDataLoaded) return;
  if (typeof DashboardData === 'undefined') {
    mockDataLoaded = true;
    return;
  }

  // Pakai data dari DashboardData (sudah di-enrich)
  const data = DashboardData.ENRICHED_UMKM.map(u => ({
    ...u,
    id: u.id,
    nama: u.name,
    lokasi: u.location,
    sektor: u.sector,
    skor: Math.round(u.avgScore * 20),
    scoreOn5: u.avgScore,
    composite: Math.round(u.avgScore * 20),
    category: u.category,
    faktor: u.weakFactor ? `Terendah: ${u.weakFactor.label} (${formatNumber(u.weakFactor.score)}/5)` : '-',
    rek: u.recommendation ? `${u.recommendation.factorLabel} — ${u.recommendation.action}` : '-',
    submitted_at: u.lastEvaluation
  }));
  AppState.umkmData = data;
  AppState.filteredData = [...data];
  AppState.listStatus = 'ready';
  AppState.currentPage = 1;
  refilterData();

  // Proteksi: Hanya set mock user jika belum ada data dari backend (mySummary)
  if (!AppState.mySummary || !AppState.mySummary.umkm) {
    const currentUserUMKM = data.find(u => u.sector === 'Makanan & Minuman') || data[0];
    AppState.currentUser = {
      umkm_name: currentUserUMKM.name,
      lokasi: currentUserUMKM.location,
      sektor: currentUserUMKM.sector,
      omzet: currentUserUMKM.omzet,
      role: 'owner'
    };

    // Mock mySummary untuk fallback
    const factors = currentUserUMKM.factors;
    AppState.mySummary = {
      umkm: {
        umkm_name: currentUserUMKM.name,
        lokasi: currentUserUMKM.location,
        sektor: currentUserUMKM.sector
      },
      latest: {
        score_on_5: currentUserUMKM.avgScore,
        health_category: currentUserUMKM.category.label,
        submitted_at: new Date().toISOString()
      },
      aggregate: {
        avg_ins: factors.ins,
        avg_ldi: factors.ldi,
        avg_weq: factors.weq,
        avg_ov: factors.ov,
        avg_ops: factors.ops,
        avg_ect: factors.ect,
        avg_score: currentUserUMKM.avgScore
      },
      counts: { total: 1 },
      members: [AppState.currentUser]
    };
    AppState.mySummaryStatus = 'ready';
    AppState.mySummaryError = null;
    syncCurrentUserUMKM();
  }

  // Dashboard stats dari mock data
  const stats = DashboardData.computeDashboardStats(data);
  AppState.dashboardStats = {
    total_umkm: stats.total,
    total_valid: stats.total,
    sehat_count: stats.excellent + stats.needAttention,
    avg_score_pct: Math.round(stats.avgScore * 20),
    best_score: Math.max(...data.map(d => d.avgScore * 20)),
    worst_score: Math.min(...data.map(d => d.avgScore * 20))
  };
  AppState.factorAverages = DashboardData.computeFactorAverages(data);
  AppState.categoryCounts = Object.entries(DashboardData.computeCategoryCounts(data)).map(([health_category, count]) => ({ health_category, count }));
  AppState.statsStatus = 'ready';

  rebuildCategoryMenus();
  mockDataLoaded = true;
  applyCategoryTheme();
  applyDynamicData();
  renderHomeSummary();
}

function isMockDataReady() {
  return mockDataLoaded && AppState.listStatus === 'ready' && AppState.umkmData.length > 0 && !AppState.myScoped;
}

/* =====================================================================
   ENSURE DATA READY — pastikan data (API atau mock fallback) sudah
   tersedia sebelum halaman dirender. Dipanggil oleh setiap navigate().
   ===================================================================== */
async function ensurePageDataReady() {
  // Tunggu initDashboard selesai jika sedang berjalan
  if (initPromise) {
    try { await initPromise; } catch {}
  }

  const hasToken = !!tokenNow();
  const hasRealData = hasToken && AppState.listStatus === 'ready' && AppState.umkmData.length > 0;
  const hasTriedLoad = hasToken && AppState.listStatus === 'ready';

  // Jika sudah punya data asli (authenticated + list ready + data ada), cukup
  if (hasRealData) return;

  // Jika belum pernah mencoba load dan tidak ada token, muat mock data
  if (!hasToken && !hasTriedLoad) {
    await loadMockData();
    return;
  }

  // Jika ada token tapi list belum ready / error, coba load dari backend
  if (hasToken && (AppState.listStatus === 'idle' || AppState.listStatus === 'error' || AppState.listStatus === 'loading')) {
    try { await loadUmkmData(); } catch {}
    // Jika backend gagal, fallback ke mock data
    if (AppState.listStatus !== 'ready' || !AppState.umkmData.length) {
      await loadMockData();
    }
    return;
  }

  // Jika list ready tapi data kosong dan belum ada real data, fallback mock
  if (AppState.listStatus === 'ready' && !AppState.umkmData.length && !hasRealData) {
    await loadMockData();
  }
}

function syncCurrentUserUMKM() {
  const s = AppState.mySummary;
  if (!s?.umkm || typeof DashboardData === 'undefined') return null;
  const agg = s.aggregate || {};
  const latest = s.latest || {};
  const factors = {};
  for (const k of DashboardData.FACTOR_KEYS) {
    factors[k] = numberOrNull(agg['avg_' + k]);
  }
  const avg = numberOrNull(latest.score_on_5) ?? numberOrNull(agg.avg_score) ?? DashboardData.calcAvgScore(factors);
  const avgScore = Math.round((avg || 0) * 100) / 100;
  const category = DashboardData.getHealthCategory(avgScore);
  const weakKey = DashboardData.getWeakestFactor(factors);
  const strongKey = DashboardData.getStrongestFactor(factors);
  const umkmObj = {
    id: s.umkm.id_umkm || 'MY-UMKM',
    name: s.umkm.umkm_name || AppState.currentUser?.umkm_name || 'UMKM Saya',
    location: s.umkm.lokasi || AppState.currentUser?.lokasi || '-',
    sector: s.umkm.sektor || AppState.currentUser?.sektor || 'Makanan & Minuman',
    omzet: AppState.currentUser?.omzet ?? 0,
    factors,
    avgScore,
    category,
    weakFactor: weakKey ? { key: weakKey, label: DashboardData.FACTOR_LABELS[weakKey], code: DashboardData.FACTOR_CODES[weakKey], score: factors[weakKey] } : null,
    strongFactor: strongKey ? { key: strongKey, label: DashboardData.FACTOR_LABELS[strongKey], code: DashboardData.FACTOR_CODES[strongKey], score: factors[strongKey] } : null,
    recommendation: null,
  };
  umkmObj.recommendation = DashboardData.generateRecommendation(umkmObj);
  currentUserUMKM = umkmObj;
  return currentUserUMKM;
}

function numberOrNull(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}
function formatNumber(value, digits = 2) {
  const n = numberOrNull(value);
  return n === null ? '-' : n.toFixed(digits);
}
function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function safeSet(id, value) {
  const el = document.getElementById(id);
  if (el) el.textContent = value;
}
function tokenNow() {
  try { return TokenStore.get(); } catch { return null; }
}
function requestContext() {
  return { epoch: dashboardEpoch, token: tokenNow(), userId: AppState.sessionUserId };
}
function isCurrent(ctx) {
  return ctx.epoch === dashboardEpoch && ctx.token === tokenNow() && ctx.token === dashboardToken &&
    (ctx.userId === null || String(ctx.userId) === String(AppState.sessionUserId));
}
function pendingRequest(key) {
  return requests[key]?.epoch === dashboardEpoch ? requests[key].promise : null;
}
function trackRequest(key, ctx, task) {
  const promise = task();
  requests[key] = { epoch: ctx.epoch, promise };
  promise.finally(() => {
    if (requests[key]?.promise === promise) delete requests[key];
  }).catch(() => {});
  return promise;
}
function responseData(res, message) {
  if (!res?.ok || !res.data) throw new Error(res?.message || message);
  return res.data;
}
function dataMessage(status, kind) {
  // Mode UMKM sendiri: statsStatus 'idle' = dashboard global tidak relevan
  if (AppState.myScoped && status === 'idle') return `Data ${kind} UMKM Anda tidak tersedia di dashboard global.`;
  if (status === 'loading' || status === 'idle') return `Memuat ${kind} dari database...`;
  if (status === 'error') return `${kind} gagal dimuat. Buka kembali halaman atau muat ulang untuk mencoba lagi.`;
  return `Belum ada ${kind} tervalidasi. Isi formulir penilaian untuk menambahkan data.`;
}
function renderDataStatus() {
  const el = document.getElementById('dashboard-data-status');
  if (!el) return;
  const errors = [AppState.profileError, AppState.statsError, AppState.listError].filter(Boolean);
  const loading = [AppState.profileStatus, AppState.statsStatus, AppState.listStatus].includes('loading');
  const empty = AppState.listStatus === 'ready' && !AppState.umkmData.length;
  el.hidden = !errors.length && !loading && !empty;
  el.textContent = errors.length ? errors.join(' ') : loading ? 'Memuat profil dan data penilaian dari database...' :
    'Belum ada penilaian tervalidasi. Isi formulir penilaian untuk menambahkan data.';
}

function toggleSidebar() {
  const isMobile = window.innerWidth <= 900;
  const sb = document.getElementById('sidebar');
  if (isMobile && sb) {
    const next = !sb.classList.contains('mobile-open');
    AppState.sidebarOpen = next;
    sb.classList.toggle('mobile-open', next);
    sb.classList.toggle('collapsed', !next);
    document.getElementById('sidebarOverlay')?.classList.toggle('show', next);
    return;
  }
  AppState.sidebarOpen = !AppState.sidebarOpen;
  sb?.classList.toggle('collapsed', !AppState.sidebarOpen);
  document.getElementById('topbar')?.classList.toggle('sidebar-closed', !AppState.sidebarOpen);
  document.getElementById('main')?.classList.toggle('sidebar-closed', !AppState.sidebarOpen);
  document.getElementById('sidebarOverlay')?.classList.remove('show');
}
function closeSidebar() {
  AppState.sidebarOpen = false;
  document.getElementById('sidebar')?.classList.remove('mobile-open');
  document.getElementById('sidebar')?.classList.add('collapsed');
  document.getElementById('topbar')?.classList.add('sidebar-closed');
  document.getElementById('main')?.classList.add('sidebar-closed');
  document.getElementById('sidebarOverlay')?.classList.remove('show');
}
window.addEventListener('resize', () => {
  if (window.innerWidth <= 900 && AppState.sidebarOpen) closeSidebar();
});
async function navigate(page) {
  const target = document.getElementById('page-' + page);
  if (!target) return;
  document.querySelectorAll('.dropdown-menu').forEach(d => d.classList.remove('show'));
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.toggle('active', n.dataset.page === page));
  target.classList.add('active');
  AppState.page = page;
  applyCategoryTheme();
  try { localStorage.setItem('nexa_last_page', page); } catch {}
  const navigation = ++navigationVersion;
  window.scrollTo(0, 0);
  if (window.innerWidth <= 900) closeSidebar();

  if (page === 'formdata') {
    await Promise.all([openAssessmentForm(navigation), loadMySummary()]);
    if (navigation === navigationVersion && AppState.page === page) applyCategoryTheme();
    return;
  }
  if (page === 'profile') {
    await Promise.all([loadProfile(), loadMySummary()]);
    if (navigation === navigationVersion && AppState.page === page) {
      applyCategoryTheme();
      renderProfilePage();
    }
    return;
  }
  if (page === 'notifications') {
    await Promise.all([loadNotifications(), loadMySummary()]);
    if (navigation === navigationVersion && AppState.page === page) applyCategoryTheme();
    return;
  }

  if (page === 'home') {
    renderPageLoadingState(target, 'Memuat ringkasan UMKM...', 'Menyiapkan skor dan grafik terbaru.');
    await ensurePageDataReady();
    if (navigation !== navigationVersion || AppState.page !== page) return;
    await loadMySummary();
    if (navigation !== navigationVersion || AppState.page !== page) return;
    if (AppState.mySummaryStatus !== 'ready') {
      renderPageLoadingState(target, 'Gagal memuat ringkasan UMKM...', AppState.mySummaryError || 'Coba muat ulang halaman atau periksa koneksi.');
      return;
    }
    restorePageContent(target);
    applyCategoryTheme();
    updateUserDisplay();
    applyDynamicData();
    renderHomeSummary();
    initHomeCharts();
    return;
  }

  if (page === 'factor') {
    renderPageLoadingState(target, 'Memuat profil faktor...', 'Menyiapkan grafik radar terbaru.');
    await ensurePageDataReady();
    if (navigation !== navigationVersion || AppState.page !== page) return;
    await loadMySummary();
    if (navigation !== navigationVersion || AppState.page !== page) return;
    if (AppState.mySummaryStatus !== 'ready') {
      renderPageLoadingState(target, 'Gagal memuat profil faktor...', AppState.mySummaryError || 'Coba muat ulang halaman atau periksa koneksi.');
      return;
    }
    restorePageContent(target);
    applyCategoryTheme();
    applyDynamicData();
    initSpiderChart();
    return;
  }

  if (page === 'distribution') {
    if (AppState.profileStatus !== 'ready') {
      renderPageLoadingState(target, 'Memuat data distribusi...', 'Menyiapkan box plot dan statistik terbaru.');
      await loadProfile();
      if (navigation !== navigationVersion || AppState.page !== page) return;
    }
    const role = String(AppState.currentUser?.role || '').toLowerCase();
    if (role === 'owner' || role === 'employee') {
      restorePageContent(target);
      await ensurePageDataReady();
      if (navigation !== navigationVersion || AppState.page !== page) return;
      await loadMySummary();
      if (navigation !== navigationVersion || AppState.page !== page) return;
      applyCategoryTheme();
      await renderOwnerDistribution();
      if (navigation !== navigationVersion || AppState.page !== page) return;
    } else {
      await ensurePageDataReady();
      if (navigation !== navigationVersion || AppState.page !== page) return;
      restorePageContent(target);
      applyDynamicData();
      updateDistributionUI();
      AppState.chartsInit.distribution = false;
      initDistCharts();
    }
    return;
  }

  if (page === 'comparison') {
    renderPageLoadingState(target, 'Memuat perbandingan UMKM...', 'Menyiapkan benchmark dan grafik radar.');
    await ensurePageDataReady();
    if (navigation !== navigationVersion || AppState.page !== page) return;
    if (AppState.profileStatus !== 'ready') await loadProfile();
    await Promise.all([loadMySummary(), loadLeaderboardData()]);
    if (navigation !== navigationVersion || AppState.page !== page) return;
    if (AppState.leaderboardStatus !== 'ready') {
      renderPageLoadingState(target, 'Gagal memuat perbandingan UMKM...', 'Coba muat ulang halaman atau periksa koneksi.');
      return;
    }
    restorePageContent(target);
    applyCategoryTheme();
    await renderComparisonPage();
    return;
  }

  if (page === 'umkmrec') {
    renderPageLoadingState(target, 'Memuat daftar UMKM & rekomendasi...', 'Menyiapkan tabel dan grafik teratas.');
    await ensurePageDataReady();
    if (navigation !== navigationVersion || AppState.page !== page) return;
    if (AppState.profileStatus !== 'ready') await loadProfile();
    await Promise.all([loadMySummary(), loadLeaderboardData()]);
    if (navigation !== navigationVersion || AppState.page !== page) return;
    if (AppState.leaderboardStatus !== 'ready') {
      renderPageLoadingState(target, 'Gagal memuat UMKM & rekomendasi...', 'Coba muat ulang halaman atau periksa koneksi.');
      return;
    }
    restorePageContent(target);
    applyCategoryTheme();
    await renderUmkmRecPage();
    return;
  }

  if (page === 'umkmsummary') {
    if (AppState.profileStatus !== 'ready') {
      renderPageLoadingState(target, 'Memuat ringkasan UMKM...', 'Menyiapkan data evaluasi dan anggota.');
      await ensurePageDataReady();
      if (navigation !== navigationVersion || AppState.page !== page) return;
      await loadProfile();
      if (navigation !== navigationVersion || AppState.page !== page) return;
      if (AppState.profileStatus !== 'ready') {
        renderPageLoadingState(target, 'Gagal memuat ringkasan UMKM...', AppState.profileError || 'Coba muat ulang halaman atau periksa koneksi.');
        return;
      }
    }
    restorePageContent(target);
    await loadUmkmSummaryPage();
    return;
  }

  if (page === 'help') {
    if (!AppState.helpInited) initHelpPage();
    await loadMySummary();
    if (navigation === navigationVersion && AppState.page === page) applyCategoryTheme();
    return;
  }
}

async function openAssessmentForm(navigation) {
  const button = document.getElementById('btnSaveEval');
  try {
    if (AppState.profileStatus !== 'ready') {
      safeSet('formMainContent', '<div class="card" style="padding:28px;text-align:center">Memuat profil akun sebelum membuka formulir...</div>');
      if (button) button.disabled = true;
      await loadProfile();
    }
    if (navigation !== navigationVersion || AppState.page !== 'formdata') return;
    if (AppState.profileStatus !== 'ready') {
      safeSet('formMainContent', '<div class="card" style="padding:28px">Formulir belum dapat dibuka karena profil gagal dimuat.</div>');
      return;
    }
    if (typeof checkSubmissionAndBuildForm === 'function') {
      await checkSubmissionAndBuildForm();
    } else if (typeof resetAndBuildForm === 'function') {
      resetAndBuildForm();
    }
    if (button) button.disabled = false;
  } catch (error) {
    if (navigation === navigationVersion) {
      safeSet('formMainContent', `Formulir gagal dibuka: ${escapeHtml(error.message)}`);
      if (button) button.disabled = true;
    }
  }
}

function updateUserDisplay() {
  const user = AppState.profileStatus === 'ready' ? AppState.currentUser : null;
  const displayName = user?.umkm_name || user?.email?.split('@')[0] || 'Pengguna';
  if (user) user.displayName = displayName;
  const initial = user ? displayName.charAt(0).toUpperCase() : '?';
  ['topbarAvatar', 'notifAvatar', 'helpAvatar', 'profileDropInitial'].forEach(id => safeSet(id, initial));
  safeSet('topbarName', user ? displayName : '-');
  safeSet('topbarRole', user ? (user.role === 'employee' ? 'Pegawai' : 'Owner') : '-');
  // Menu akun di topbar
  safeSet('profileDropName', user ? displayName : 'Pengguna');
  safeSet('profileDropEmail', user?.email || 'Akun NusaMetrics');
  safeSet('profileDropRole', user ? (user.role === 'employee' ? 'Pegawai UMKM' : 'Pemilik UMKM') : 'Belum masuk');
  document.querySelectorAll('.welcome-name').forEach(el => { el.textContent = user ? displayName : 'Pengguna'; });
  safeSet('notif-halo', user ? `Halo, ${displayName}!` : 'Notifikasi akun');
}
function loadProfile() {
  const pending = pendingRequest('profile');
  if (pending) return pending;
  const ctx = requestContext();
  AppState.profileStatus = 'loading';
  AppState.profileError = '';
  AppState.currentUser = null;
  // A fresh /me result, rather than the login cache, owns profile identity.
  ctx.userId = null;
  updateUserDisplay();
  renderProfilePage();
  renderDataStatus();
  return trackRequest('profile', ctx, async () => {
    try {
      const user = responseData(await DashboardAPI.getMe(), 'Profil gagal dimuat.');
      if (!isCurrent(ctx)) return false;
      if (user.user_id === null || user.user_id === undefined) throw new Error('Identitas profil tidak tersedia.');
      if (AppState.sessionUserId !== null && String(AppState.sessionUserId) !== String(user.user_id)) {
        throw new Error('Identitas akun berubah. Masuk kembali untuk memuat sesi baru.');
      }
      AppState.sessionUserId = user.user_id;
      AppState.currentUser = user;
      AppState.profileStatus = 'ready';
      return true;
    } catch (error) {
      if (!isCurrent(ctx)) return false;
      AppState.currentUser = null;
      AppState.profileStatus = 'error';
      AppState.profileError = `Profil gagal dimuat: ${error.message}`;
      return false;
    } finally {
      if (isCurrent(ctx)) {
        updateUserDisplay();
        renderProfilePage();
        renderDataStatus();
      }
    }
  });
}

function recommendation(category) {
  const rules = {
    'SANGAT SEHAT': 'Pertahankan Kinerja',
    'SEHAT': 'Optimalisasi Proses',
    'CUKUP SEHAT': 'Peningkatan SDM',
    'KURANG SEHAT': 'Intervensi Segera',
    'SANGAT BAIK': 'Pertahankan Kinerja',
    'BAIK': 'Optimalisasi Proses',
    'CUKUP': 'Peningkatan SDM',
    'BURUK': 'Intervensi Segera',
    'PERLU PERHATIAN': 'Intervensi Segera',
  };
  const key = String(category || '').toUpperCase();
  return rules[key] ? `Berbasis aturan kategori: ${rules[key]}` : 'Aturan rekomendasi belum tersedia untuk kategori ini';
}
function lowestFactor(factors) {
  return FACTORS.filter(f => factors[f.key] !== null).sort((a, b) => factors[a.key] - factors[b.key])[0] ?? null;
}
function mapUmkm(row) {
  const factors = Object.fromEntries(FACTORS.map(f => [f.key, numberOrNull(row['score_' + f.key])]));
  const lowest = lowestFactor(factors);
  const scoreOn5 = numberOrNull(row.score_on_5);
  return {
    id: String(row.submission_id),
    submission_id: String(row.submission_id),
    nama: row.umkm_name ?? '',
    lokasi: row.lokasi ?? '',
    sektor: row.sektor ?? '',
    omzet: row.omzet ?? null,
    scoreOn5,
    score_on_5: scoreOn5,
    skor: scoreOn5 === null ? null : scoreOn5 * 20,
    composite: numberOrNull(row.score_composite),
    factors,
    category: row.health_category ?? null,
    submitted_at: row.submitted_at ?? null,
    lowestFactor: lowest?.key ?? null,
    faktor: lowest ? `Terendah: ${lowest.label} (${formatNumber(factors[lowest.key] * 5)}/5)` : 'Skor faktor belum tersedia',
    rek: recommendation(row.health_category),
  };
}
function loadUmkmData() {
  const pending = pendingRequest('list');
  if (pending) return pending;
  const ctx = requestContext();
  AppState.listStatus = 'loading';
  AppState.listError = '';
  AppState.umkmData = [];
  AppState.filteredData = [];
  mockDataLoaded = false;
  rebuildCategoryMenus();
  applyDynamicData();
  return trackRequest('list', ctx, async () => {
    try {
      // Load full UMKM list for ALL authenticated users (owner, employee, admin)
      // Backend umkm_list endpoint is accessible to all authenticated users.
      const rows = [];
      const seen = new Set();
      let total = null;
      let offset = 0;
      do {
        const data = responseData(await DashboardAPI.getUmkmList({ limit: 100, offset }), 'Daftar penilaian gagal dimuat.');
        if (!isCurrent(ctx)) return false;
        const returnedTotal = numberOrNull(data.total);
        if (!Array.isArray(data.rows) || !Number.isInteger(returnedTotal) || returnedTotal < 0) throw new Error('Respons daftar penilaian tidak valid.');
        if (total !== null && total !== returnedTotal) throw new Error('Data berubah saat dimuat. Muat ulang agar daftar lengkap.');
        total = returnedTotal;
        if (!data.rows.length && offset < total) throw new Error('Daftar penilaian belum lengkap. Muat ulang untuk mencoba lagi.');
        for (const row of data.rows) {
          if (row.submission_id === null || row.submission_id === undefined || seen.has(String(row.submission_id))) {
            throw new Error('Daftar berubah atau ID penilaian tidak valid. Muat ulang untuk mencoba lagi.');
          }
          seen.add(String(row.submission_id));
          rows.push(mapUmkm(row));
        }
        offset += data.rows.length;
      } while (offset < total);
      if (rows.length !== total) throw new Error('Jumlah penilaian tidak sesuai respons database.');
      if (!isCurrent(ctx)) return false;
      AppState.umkmData = rows;
      AppState.listStatus = 'ready';
      const userRole = String(AppState.currentUser?.role || '').toLowerCase();
      AppState.myScoped = (userRole === 'owner' || userRole === 'employee');
      AppState.currentPage = 1;
      refilterData();

      // Also load my_summary for "my UMKM" reference (profile, comparison)
      const role = String(AppState.currentUser?.role || '').toLowerCase();
      if (role === 'owner' || role === 'employee') {
        const myRes = await DashboardAPI.getMySummary();
        if (!isCurrent(ctx)) return true; // list already loaded
        if (myRes?.ok && myRes.data) {
          const s = myRes.data;
          AppState.mySummary = s;
          AppState.mySummaryStatus = 'ready';
          AppState.mySummaryError = '';
          syncCurrentUserUMKM();
        }
      }
      return true;
    } catch (error) {
      if (!isCurrent(ctx)) return false;
      AppState.umkmData = [];
      AppState.filteredData = [];
      AppState.listStatus = 'error';
      AppState.listError = `Daftar penilaian gagal dimuat: ${error.message}`;
      return false;
    } finally {
      if (isCurrent(ctx)) {
        applyCategoryTheme();
        applyDynamicData();
        renderActiveCharts();
        renderHomeSummary();
      }
    }
  });
}
function loadDashboardData() {
  const pending = pendingRequest('stats');
  if (pending) return pending;
  const ctx = requestContext();

  // Mode UMKM sendiri: dashboard stats global tidak relevan — pakai my_summary.
  const role = String(AppState.currentUser?.role || '').toLowerCase();
  if (role === 'owner' || role === 'employee') {
    AppState.statsStatus = 'idle';
    AppState.myScoped = true;
    return Promise.resolve();
  }

  AppState.statsStatus = 'loading';
  AppState.statsError = '';
  AppState.dashboardStats = null;
  AppState.factorAverages = null;
  AppState.categoryCounts = [];
  AppState.factorStddev = null;
  applyDynamicData();
  return trackRequest('stats', ctx, async () => {
    try {
      const data = responseData(await DashboardAPI.getStats(), 'Agregat penilaian gagal dimuat.');
      if (!isCurrent(ctx)) return false;
      if (!data.stats || !data.factor_averages || !Array.isArray(data.category_counts) || !data.factor_stddev) {
        throw new Error('Respons agregat penilaian tidak valid.');
      }
      AppState.dashboardStats = data.stats;
      AppState.factorAverages = data.factor_averages;
      AppState.categoryCounts = data.category_counts;
      AppState.factorStddev = data.factor_stddev;
      AppState.statsStatus = 'ready';
      return true;
    } catch (error) {
      if (!isCurrent(ctx)) return false;
      AppState.statsStatus = 'error';
      AppState.statsError = `Agregat penilaian gagal dimuat: ${error.message}`;
      return false;
    } finally {
      if (isCurrent(ctx)) {
        applyDynamicData();
        renderActiveCharts();
      }
    }
  });
}

function applyFilter(data, filter) {
  if (!filter || filter === 'semua') return data;
  return data.filter(u => u.sektor.toLowerCase() === filter.toLowerCase());
}
function refilterData() {
  const q = AppState.search.toLowerCase();
  AppState.filteredData = applyFilter(AppState.umkmData, AppState.activeFilter).filter(u => !q ||
    [u.nama, u.lokasi, u.sektor, u.id, u.rek].some(value => String(value).toLowerCase().includes(q)));
}
function handleSearch(value) {
  AppState.search = String(value || '').trim();
  AppState.currentPage = 1;
  if (AppState.page === 'umkmrec') {
    renderUmkmRecPage();
  } else {
    refilterData();
    applyDynamicData();
  }
}
function filterByKategori(category) {
  AppState.activeFilter = category || 'semua';
  AppState.currentPage = 1;
  document.querySelectorAll('#filterDrop .dropdown-item').forEach(btn => {
    const match = (btn.dataset.sector || '').toLowerCase() === AppState.activeFilter.toLowerCase();
    btn.classList.toggle('selected', match);
    btn.setAttribute('aria-checked', match ? 'true' : 'false');
    const chk = btn.querySelector('.filter-check');
    if (chk) chk.textContent = match ? '\u2713' : '';
  });
  document.getElementById('filterDrop')?.classList.remove('show');
  if (AppState.page === 'umkmrec') {
    renderUmkmRecPage();
  } else {
    refilterData();
    applyDynamicData();
  }
}
function filterUmkmTable(sector) { filterByKategori(sector); }
function rebuildCategoryMenus() {
  // #filterDrop managed directly in index.html for sector filtering
}
function formatOmzet(value) {
  if (value === null || value === undefined || value === '') return '-';
  try { return BigInt(value).toLocaleString('id-ID'); } catch { return String(value); }
}
function renderUmkmTable() {
  const data = AppState.filteredData;
  const ready = AppState.listStatus === 'ready';

  // Toggle notice scope: admin-only data antar-UMKM
  const scopeNotice = document.getElementById('umkmrec-scope-notice');
  if (scopeNotice) scopeNotice.hidden = !AppState.myScoped;
  const filterBtn = document.getElementById('umkmrec-filter-btn');
  if (filterBtn) filterBtn.disabled = AppState.myScoped;

  const totalPages = Math.max(1, Math.ceil(data.length / AppState.pageSize));
  AppState.currentPage = Math.min(AppState.currentPage, totalPages);
  const start = (AppState.currentPage - 1) * AppState.pageSize;
  const slice = data.slice(start, start + AppState.pageSize);
  const tbody = document.getElementById('umkmTableBody');
  if (tbody) {
    if (AppState.myScoped) {
      // Owner/pegawai: tampilkan 1 baris "UMKM Anda", tanpa link ID / filter
      const me = AppState.umkmData[0];
      if (!me || !ready) {
        tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;padding:32px">${escapeHtml(!ready ? dataMessage(AppState.listStatus, 'UMKM Anda') : 'Belum ada data.')}</td></tr>`;
      } else {
        tbody.innerHTML = `<tr>
          <td class="umkm-id"><span style="color:var(--mute);font-size:12px">UMKM Anda</span></td>
          <td class="umkm-name">${escapeHtml(me.nama || '-')}</td>
          <td>${escapeHtml(me.lokasi || '-')}</td>
          <td>${escapeHtml(me.sektor || '-')}</td>
          <td>${escapeHtml(formatOmzet(me.omzet))}</td>
          <td>${me.scoreOn5 === null ? '-' : formatNumber(me.scoreOn5) + ' / 5'}</td>
          <td>${escapeHtml(me.faktor)}</td>
          <td>${escapeHtml(me.rek)}</td>
        </tr>`;
      }
    } else if (!ready || !slice.length) {
      const message = !ready ? dataMessage(AppState.listStatus, 'Daftar penilaian') : AppState.umkmData.length ?
        'Tidak ada penilaian yang cocok dengan pencarian dan filter.' : dataMessage('ready', 'penilaian');
      tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;padding:32px">${escapeHtml(message)}</td></tr>`;
    } else {
      tbody.innerHTML = slice.map(u => `<tr>
        <td class="umkm-id"><button type="button" class="page-btn" data-submission-id="${escapeHtml(u.id)}">${escapeHtml(u.id)}</button></td>
        <td class="umkm-name">${escapeHtml(u.nama || '-')}</td>
        <td>${escapeHtml(u.lokasi || '-')}</td>
        <td>${escapeHtml(u.sektor || '-')}</td>
        <td>${escapeHtml(formatOmzet(u.omzet))}</td>
        <td>${formatNumber(u.skor)}/100</td>
        <td>${escapeHtml(u.faktor)}</td>
        <td>${escapeHtml(u.rek)}</td>
      </tr>`).join('');
      tbody.querySelectorAll('[data-submission-id]').forEach(button => {
        button.addEventListener('click', () => showUmkmDetail(button.dataset.submissionId));
      });
    }
  }
  if (AppState.myScoped) {
    // Satu baris = "UMKM Anda"
    safeSet('paginationInfo', '1 data (UMKM Anda)');
    safeSet('table-range', '1-1');
    safeSet('rec-total-count', '1');
    safeSet('stat-total-rec', '1');
    const pay = document.getElementById('umkmrec-pagination');
    if (pay) pay.style.display = 'none';
  } else {
    safeSet('paginationInfo', ready ? `Halaman ${AppState.currentPage} dari ${totalPages} (${data.length} data sesuai filter)` : '-');
    safeSet('table-range', ready ? (data.length ? `${start + 1}-${start + slice.length}` : '0') : '-');
    safeSet('rec-total-count', ready ? data.length : '-');
    safeSet('stat-total-rec', ready ? data.length : '-');
    const pay = document.getElementById('umkmrec-pagination');
    if (pay) pay.style.display = '';
  }
  const scores = data.map(u => u.scoreOn5).filter(s => s !== null);
  const mean = scores.length ? scores.reduce((sum, score) => sum + score, 0) / scores.length : null;
  if (AppState.myScoped) {
    safeSet('stat-avg-rec', mean === null ? '-' : `${formatNumber(mean)} / 5`);
    const fill = document.querySelector('#page-umkmrec .progress-bar-fill');
    if (fill) fill.style.width = `${mean === null ? 0 : mean * 20}%`;
    safeSet('critical-sector', '-');
    const criticalLabel = document.querySelector('#critical-sector')?.previousElementSibling;
    if (criticalLabel) criticalLabel.textContent = 'SEKTOR (1 UMKM)';
  } else {
    safeSet('stat-avg-rec', mean === null ? '-' : `${formatNumber(mean * 20)}/100`);
    const fill = document.querySelector('#page-umkmrec .progress-bar-fill');
    if (fill) fill.style.width = `${mean === null ? 0 : mean * 20}%`;
  }
  renderPaginationBtns(AppState.currentPage, ready ? totalPages : 1);
  const sectors = sectorStats(data).filter(s => s.mean !== null).sort((a, b) => a.mean - b.mean);
  safeSet('critical-sector', ready && sectors.length ? `${sectors[0].name || 'Tanpa sektor'} (${formatNumber(sectors[0].mean)}/5, n=${sectors[0].scored})` : '-');
  const criticalLabel = document.querySelector('#critical-sector')?.previousElementSibling;
  if (criticalLabel) criticalLabel.textContent = 'SEKTOR DENGAN RERATA TERENDAH (FILTER)';
  const counts = new Map();
  data.forEach(u => counts.set(u.category, (counts.get(u.category) || 0) + 1));
  const lowCounts = FACTORS.map(f => ({ ...f, count: data.filter(u => u.lowestFactor === f.key).length })).filter(f => f.count);
  if (AppState.myScoped) {
    const me = data[0];
    safeSet('recommendation-summary', !me
      ? 'Belum ada data UMKM Anda.'
      : `UMKM Anda: kategori <strong>${escapeHtml(me.category || 'Belum dievaluasi')}</strong>. ${me.lowestFactor ? `Faktor terendah saat ini: ${FACTORS.find(f=>f.key===me.lowestFactor)?.label}. ` : ''}Fokus perbaikan pada faktor terendah, lalu pantau di Beranda.`);
  } else {
    safeSet('recommendation-summary', !ready ? dataMessage(AppState.listStatus, 'Daftar penilaian') : !data.length ?
      'Tidak ada penilaian dalam filter ini.' :
      `Berdasarkan ${data.length} penilaian sesuai filter. Kategori tersimpan: ${[...counts].map(([category, count]) => `${category ?? 'Tanpa kategori'}: ${count}`).join('; ')}. ` +
      (lowCounts.length ? `Faktor terendah per penilaian (jika seri, urutan INS, LDI, WEQ, OV, OPS, ECT): ${lowCounts.map(f => `${f.label}: ${f.count}`).join('; ')}. ` : 'Skor faktor belum tersedia. ') +
      'Rekomendasi tabel adalah aturan berdasarkan kategori, bukan catatan intervensi.');
  }
}
function renderPaginationBtns(current, total) {
  const wrap = document.getElementById('paginationBtns');
  if (!wrap) return;
  wrap.replaceChildren();
  const pages = total <= 7 ? Array.from({ length: total }, (_, i) => i + 1) :
    [...new Set([1, current - 1, current, current + 1, total].filter(p => p >= 1 && p <= total))].sort((a, b) => a - b);
  const add = (label, page, disabled, active = false) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'page-btn' + (active ? ' active' : '');
    button.textContent = label;
    button.disabled = disabled;
    button.setAttribute('aria-label', label === '‹' ? 'Halaman sebelumnya' : label === '›' ? 'Halaman berikutnya' : `Halaman ${label}`);
    if (active) button.setAttribute('aria-current', 'page');
    button.addEventListener('click', () => goToPage(page));
    wrap.appendChild(button);
  };
  add('‹', current - 1, current <= 1);
  pages.forEach((page, i) => {
    if (i && page - pages[i - 1] > 1) add('...', 0, true);
    add(String(page), page, false, page === current);
  });
  add('›', current + 1, current >= total);
}
function goToPage(page) {
  if (page < 1 || page > Math.ceil(AppState.filteredData.length / AppState.pageSize)) return;
  AppState.currentPage = page;
  // Render tabel sesuai halaman aktif
  if (AppState.page === 'umkmrec') {
    renderUmkmRecPage();
  } else {
    renderUmkmTable();
  }
}
function showUmkmDetail(id) {
  const u = AppState.umkmData.find(row => row.id === String(id));
  if (!u) return;
  const catLabel = typeof u.category === 'object' && u.category ? u.category.label : (u.category ?? '-');
  showToast(`${u.nama || 'Penilaian'} (ID ${u.id}): ${formatNumber(u.scoreOn5)}/5. Kategori: ${catLabel}. ${u.faktor}. ${u.rek}`);
}

function aggregateFactors() {
  // Scope UMKM sendiri: pakai agregat 6 faktor dari my_summary (skala 0–5)
  if (AppState.myScoped && AppState.mySummary?.aggregate) {
    return FACTORS.map(f => ({ ...f, value: numberOrNull(AppState.mySummary.aggregate?.['avg_' + f.key]) }));
  }
  // Scope global (admin): pakai factor_averages dari dashboard stats
  return FACTORS.map(f => ({ ...f, value: numberOrNull(AppState.factorAverages?.['avg_' + f.key + '_5']) }));
}
function getFactorBadge(score) {
  if (score === null) return { label: 'Belum tersedia', className: '' };
  if (score < 1.8) return { label: 'CRITICAL', className: 'badge-critical' };
  if (score < 2) return { label: 'LOW', className: 'badge-low' };
  if (score < 2.5) return { label: 'AVERAGE', className: 'badge-average' };
  if (score < 3) return { label: 'GOOD', className: 'badge-good' };
  if (score < 3.5) return { label: 'OPTIMAL', className: 'badge-optimal' };
  return { label: 'PEAK', className: 'badge-peak' };
}
function sectorStats(data) {
  const sectors = new Map();
  data.forEach(u => {
    if (!sectors.has(u.sektor)) sectors.set(u.sektor, { name: u.sektor, count: 0, scored: 0, sum: 0 });
    const s = sectors.get(u.sektor);
    s.count++;
    if (u.scoreOn5 !== null) { s.scored++; s.sum += u.scoreOn5; }
  });
  return [...sectors.values()].map(s => ({ ...s, mean: s.scored ? s.sum / s.scored : null }));
}
function updateTotalDisplay(total) {
  safeSet('donut-total', total ?? '-');
  safeSet('stat-total-umkm', total ?? '-');
}
function updateDonutLegend() {
  const legend = document.querySelector('#page-home .legend');
  if (!legend) return;
  legend.replaceChildren();
  if (AppState.statsStatus !== 'ready' || !AppState.categoryCounts.length) {
    legend.textContent = dataMessage(AppState.statsStatus, 'kategori penilaian');
    return;
  }
  AppState.categoryCounts.forEach((row, i) => {
    const item = document.createElement('div');
    item.className = 'legend-item';
    const dot = document.createElement('span');
    dot.className = 'legend-dot';
    dot.style.backgroundColor = categoryColors()[i % categoryColors().length];
    item.append(dot, document.createTextNode(`${row.health_category ?? 'Tanpa kategori'} (${row.count})`));
    legend.appendChild(item);
  });
}
function applyDynamicData() {
  const stats = AppState.dashboardStats;
  const ready = AppState.statsStatus === 'ready';
  const isMy = AppState.myScoped || ['owner', 'employee'].includes(String(AppState.currentUser?.role || '').toLowerCase());
  const total = ready ? numberOrNull(stats?.total_umkm) : null;
  updateTotalDisplay(total);
  const valid = numberOrNull(stats?.total_valid);
  const sehat = numberOrNull(stats?.sehat_count);
  if (isMy) {
    safeSet('stat-sehat-pct', '1 UMKM');
    const healthLabel = document.querySelector('#stat-sehat-pct')?.previousElementSibling;
    if (healthLabel) healthLabel.textContent = 'Cakupan akun ini';
    const myScore = numberOrNull(AppState.mySummary?.latest?.score_on_5);
    safeSet('stat-best-score', myScore === null ? '-' : formatNumber(myScore));
    safeSet('stat-worst-score', myScore === null ? '-' : formatNumber(myScore));
  } else {
    safeSet('stat-sehat-pct', ready && valid > 0 && sehat !== null ? `${formatNumber(sehat / valid * 100, 1)}%` : '-');
    const healthLabel = document.querySelector('#stat-sehat-pct')?.previousElementSibling;
    if (healthLabel) healthLabel.textContent = 'Sehat (komposit >= 0,6)';
    safeSet('stat-best-score', ready ? formatNumber(stats?.best_score) : '-');
    safeSet('stat-worst-score', ready ? formatNumber(stats?.worst_score) : '-');
  }
  updateDonutLegend();

  const factors = aggregateFactors();
  document.querySelectorAll('#page-factor .factor-card').forEach((card, i) => {
    const factor = factors[i];
    if (!factor) return;
    const score = card.querySelector('.factor-score');
    if (score) score.innerHTML = `${factor.value === null ? '--' : formatNumber(factor.value)}<span> / 5.0</span>`;
    const badge = card.querySelector('.factor-badge');
    if (badge) {
      const status = getFactorBadge(factor.value);
      badge.textContent = status.label;
      badge.className = `factor-badge ${status.className}`;
    }
    const dev = card.querySelector('.factor-dev');
    if (isMy) {
      if (dev) dev.textContent = factor.value === null ? 'Menunggu evaluasi periode aktif' : 'Hasil periode aktif usaha';
    } else {
      const sd = numberOrNull(AppState.factorStddev?.['stddev_' + factor.key]);
      if (dev) dev.textContent = sd === null ? 'SD populasi: belum tersedia' : `SD populasi: ${formatNumber(sd * 5)} (skala 0-5)`;
    }
    const fill = card.querySelector('.factor-progress-fill');
    if (fill) {
      const pct = factor.value === null ? 0 : Math.max(0, Math.min(100, (factor.value / 5) * 100));
      fill.style.width = pct.toFixed(1) + '%';
      fill.style.background = factor.value === null ? '#CBD5E1' : scoreColor(factor.value);
    }
  });

  const ranked = factors.filter(f => f.value !== null).sort((a, b) => a.value - b.value);
  let summary = '';
  if (isMy) {
    if (!ranked.length) {
      summary = 'Belum ada skor gabungan yang terhitung pada periode evaluasi aktif. Pastikan Pemilik dan Pegawai telah mengisi formulir.';
    } else {
      const low = ranked[0];
      const high = ranked[ranked.length - 1];
      summary = `Evaluasi usaha Anda mencatat kekuatan utama pada ${high.label} (${formatNumber(high.value)}/5) dan prioritas perbaikan pada ${low.label} (${formatNumber(low.value)}/5). Fokuskan langkah perbaikan pada faktor terendah untuk mendorong skor keseluruhan.`;
    }
  } else {
    summary = !ready ? dataMessage(AppState.statsStatus, 'agregat penilaian') : !ranked.length ?
      `Agregat global: ${total ?? '-'} penilaian tervalidasi. Skor faktor belum tersedia.` :
      `Agregat global dari ${total ?? '-'} penilaian tervalidasi. Rerata faktor (rendah ke tinggi): ${ranked.map(f => `${f.label} ${formatNumber(f.value)}/5`).join('; ')}.`;
  }
  const execEl = document.getElementById('factor-exec-text');
  if (execEl) execEl.textContent = summary;
  const prioEl = document.getElementById('factor-priority-text');
  if (prioEl) {
    prioEl.textContent = ranked.length
      ? `${ranked[0].label}: ${formatNumber(ranked[0].value)}/5`
      : 'Menunggu data evaluasi.';
  }
  const strEl = document.getElementById('factor-strength-text');
  if (strEl) {
    strEl.textContent = ranked.length
      ? `${ranked[ranked.length - 1].label}: ${formatNumber(ranked[ranked.length - 1].value)}/5`
      : 'Menunggu data evaluasi.';
  }

  renderDataStatus();
  updateExistingCharts();
}
function distributionStats(data = AppState.filteredData) {
  const scored = data.filter(u => u.scoreOn5 !== null && u.scoreOn5 >= 0 && u.scoreOn5 <= 5);
  const sorted = scored.map(u => u.scoreOn5).sort((a, b) => a - b);
  const n = sorted.length;
  const mean = n ? sorted.reduce((sum, s) => sum + s, 0) / n : null;
  const sd = n ? Math.sqrt(sorted.reduce((sum, s) => sum + (s - mean) ** 2, 0) / n) : null;
  const q1 = n ? sorted[Math.floor(n * 0.25)] : null;
  const q2 = n ? sorted[Math.floor(n * 0.5)] : null;
  const q3 = n ? sorted[Math.floor(n * 0.75)] : null;
  const bins = Array(10).fill(0);
  scored.forEach(u => { bins[Math.min(9, Math.floor(u.scoreOn5 / 0.5))]++; });
  const outliers = sd > 0 ? scored.map(u => ({ ...u, z: Math.abs(u.scoreOn5 - mean) / sd })).filter(u => u.z > 2.5).sort((a, b) => b.z - a.z) : [];
  return { n, mean, sd, q1, q2, q3, iqr: n ? q3 - q1 : null, min: n ? sorted[0] : null, max: n ? sorted[n - 1] : null, bins, outliers };
}
function updateDistributionUI() {
  const d = distributionStats();
  const ready = AppState.listStatus === 'ready';
  // Toggle notice scope
  const distNotice = document.getElementById('dist-scope-notice');
  if (distNotice) distNotice.hidden = !AppState.myScoped;
  const compNotice = document.getElementById('comp-scope-notice');
  if (compNotice) compNotice.hidden = !AppState.myScoped;
  safeSet('dist-populasi', ready
    ? (AppState.myScoped ? `1 penilaian (UMKM Anda), ${d.n} skor tersedia` : `Filter: ${AppState.filteredData.length} penilaian, ${d.n} skor tersedia`)
    : dataMessage(AppState.listStatus, 'distribusi skor'));
  safeSet('dist-mean', `μ: ${formatNumber(d.mean)}`);
  [['bw-median-score', d.q2], ['bw-q1', d.q1], ['bw-q2', d.q2], ['bw-q3', d.q3], ['bw-iqr', d.iqr]].forEach(([id, value]) => safeSet(id, formatNumber(value)));
  safeSet('outlier-count-title', `Data Outlier (${ready ? d.outliers.length : '-'})`);
  const tbody = document.getElementById('outlier-tbody');
  if (tbody) tbody.innerHTML = d.outliers.length ? d.outliers.map(u => `<tr><td>${escapeHtml(u.id)}</td><td class="z-score">${formatNumber(u.z)}</td></tr>`).join('') :
    `<tr><td colspan="2">${escapeHtml(!ready ? dataMessage(AppState.listStatus, 'distribusi skor') : !d.n ? 'Tidak ada skor tersedia dalam filter ini.' : (AppState.myScoped ? 'Outlier dihitung antar-UMKM (admin). Untuk akun Anda, tidak ada outlier karena hanya 1 penilaian.' : 'Tidak ada outlier (|Z| > 2,5).'))}</td></tr>`;
  safeSet('distribution-insight', !ready ? dataMessage(AppState.listStatus, 'distribusi skor') : !d.n ?
    'Tidak ada skor tersedia dalam filter ini. Ubah filter atau tambahkan penilaian.' :
    (AppState.myScoped
      ? `Skor UMKM Anda: ${formatNumber(d.mean)}/5. Box-plot dan outlier dihitung dari data antar-UMKM (admin); untuk 1 penilaian, Q1=Q2=Q3=skor, outlier tidak berlaku.`
      : `${d.n} skor aktual sesuai filter tabel. Rerata ${formatNumber(d.mean)}, SD populasi ${formatNumber(d.sd)}, minimum ${formatNumber(d.min)}, maksimum ${formatNumber(d.max)} pada skala 0-5. Kotak Q1-Q3; garis rentang minimum-maksimum. Outlier dihitung dengan |Z| > 2,5.`));
  const wrap = document.querySelector('.boxplot-wrap');
  if (wrap) {
    wrap.setAttribute('role', 'img');
    wrap.setAttribute('aria-label', d.n ? `Skala 0-5. Minimum ${d.min}, Q1 ${d.q1}, median ${d.q2}, Q3 ${d.q3}, maksimum ${d.max}.` : 'Belum ada skor untuk box plot.');
    const line = wrap.querySelector('.boxplot-line');
    const box = wrap.querySelector('.boxplot-box');
    const median = wrap.querySelector('.boxplot-median');
    [line, box, median].forEach(el => { if (el) el.style.visibility = d.n ? 'visible' : 'hidden'; });
    if (d.n) {
      if (line) { line.style.left = `${d.min * 20}%`; line.style.right = 'auto'; line.style.width = `${(d.max - d.min) * 20}%`; }
      if (box) { box.style.left = `${d.q1 * 20}%`; box.style.width = `${d.iqr * 20}%`; }
      if (median) median.style.left = `calc(${d.q2 * 20}% - 1px)`;
    }
  }
  if (window.histChartInst) {
    window.histChartInst.data.datasets[0].data = d.bins;
    window.histChartInst.update('none');
  }
  return d.bins;
}
function refreshAllCharts() {
  return Promise.all([loadDashboardData(), loadUmkmData()]).then(() => {
    applyDynamicData();
    renderActiveCharts();
  }).catch(error => { showToast(`Actualisasi data gagal: ${error.message}`, 'error'); });
}

function csvCell(value) {
  let text = String(value ?? '');
  if (/^[\s\uFEFF]*[=+\-@]/.test(text) || /^[\t\r\n]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}
function downloadCsv(filename, headers, rows) {
  try {
    const csv = [headers, ...rows].map(row => row.map(csvCell).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Unduhan CSV dimulai.', 'success');
  } catch (error) { showToast(`Ekspor gagal: ${error.message}`, 'error'); }
}
function exportData() {
  if (AppState.listStatus !== 'ready') return showToast('Tunggu hingga daftar penilaian berhasil dimuat.', 'error');
  downloadCsv('NusaMetrics_Penilaian.csv', ['ID Submission', 'Nama UMKM', 'Lokasi', 'Sektor', 'Omzet', 'Skor /5', 'Kategori', ...FACTORS.map(f => f.key.toUpperCase() + ' (0-1)'), 'Faktor Terendah', 'Rekomendasi Berbasis Aturan', 'Waktu Tersimpan'],
    AppState.filteredData.map(u => [u.id, u.nama, u.lokasi, u.sektor, u.omzet, u.scoreOn5, u.category, ...FACTORS.map(f => u.factors[f.key]), u.faktor, u.rek, u.submitted_at]));
}
function exportOutliers() {
  if (AppState.listStatus !== 'ready') return showToast('Tunggu hingga daftar penilaian berhasil dimuat.', 'error');
  const d = distributionStats();
  if (!d.outliers.length) return showToast('Tidak ada outlier dalam filter ini untuk diekspor.');
  downloadCsv('NusaMetrics_Outlier.csv', ['ID Submission', 'Nama UMKM', 'Skor /5', 'Rerata Filter', 'SD Populasi', '|Z|'],
    d.outliers.map(u => [u.id, u.nama, u.scoreOn5, d.mean, d.sd, u.z]));
}

function loadNotifications(options = {}) {
  const pending = pendingRequest('notifications');
  if (pending && !options.force) return pending;
  if (options.force) delete requests.notifications;
  const more = options.more === true;
  const state = AppState.notifications;
  if (more && state.cursor === null) return Promise.resolve(false);
  const ctx = requestContext();
  const version = ++notificationVersion;
  const cursor = more ? state.cursor : null;
  state.status = 'loading';
  state.error = '';
  if (!more) { state.rows = []; state.unread = null; state.cursor = null; }
  renderNotifications();
  return trackRequest('notifications', ctx, async () => {
    try {
      const profile = pendingRequest('profile') || (AppState.profileStatus !== 'ready' ? loadProfile() : null);
      if (profile) await profile;
      if (!isCurrent(ctx) || version !== notificationVersion) return false;
      if (AppState.profileStatus !== 'ready') throw new Error('Profil akun belum berhasil dimuat.');
      const userId = String(AppState.currentUser.user_id);
      const data = responseData(await NotificationAPI.list({ beforeId: cursor, limit: 20 }), 'Notifikasi gagal dimuat.');
      if (!isCurrent(ctx) || version !== notificationVersion || userId !== String(AppState.sessionUserId)) return false;
      if (!Array.isArray(data.rows) || !Number.isInteger(data.unread_count) || data.unread_count < 0 ||
          data.rows.some(row => String(row.user_id) !== userId) ||
          (data.next_before_id !== null && !/^[1-9]\d*$/.test(String(data.next_before_id)))) {
        throw new Error('Respons notifikasi tidak valid.');
      }
      const rows = more ? [...state.rows, ...data.rows] : data.rows;
      state.rows = [...new Map(rows.map(row => [String(row.id), row])).values()];
      state.unread = data.unread_count;
      state.cursor = data.next_before_id;
      state.status = 'ready';
      return true;
    } catch (error) {
      if (!isCurrent(ctx) || version !== notificationVersion) return false;
      state.status = 'error';
      state.unread = null;
      state.error = `Notifikasi gagal dimuat: ${error.message}`;
      return false;
    } finally {
      if (isCurrent(ctx) && version === notificationVersion) renderNotifications();
    }
  });
}
function renderNotifications() {
  const state = AppState.notifications;
  const known = state.unread !== null && state.status !== 'error';
  ['notif-badge-count-text', 'notif-badge-num'].forEach(id => safeSet(id, known ? state.unread : '-'));
  document.querySelectorAll('#topbar .notif-badge').forEach(dot => { dot.hidden = !known || state.unread <= 0; });
  const markAll = document.getElementById('markNotificationsRead');
  if (markAll) markAll.disabled = state.marking || state.status !== 'ready' || !state.unread;
  const container = document.getElementById('notif-list-container');
  if (!container) return;
  container.replaceChildren();
  state.rows.forEach(row => {
    const item = document.createElement('article');
    item.className = 'notif-item ' + (row.read_at === null ? 'unread' : 'read');
    const content = document.createElement('div');
    content.className = 'notif-item-content';
    const title = document.createElement('div');
    title.className = 'notif-item-title';
    title.textContent = row.title ?? '';
    const message = document.createElement('div');
    message.className = 'notif-item-desc';
    message.textContent = row.message ?? '';
    const time = document.createElement('time');
    time.className = 'notif-item-time';
    const date = new Date(row.created_at);
    time.textContent = Number.isNaN(date.getTime()) ? String(row.created_at ?? '-') : date.toLocaleString('id-ID');
    if (!Number.isNaN(date.getTime())) time.dateTime = row.created_at;
    const readStatus = document.createElement('p');
    readStatus.textContent = row.read_at === null ? 'Belum dibaca' : 'Sudah dibaca';
    content.append(title, message, readStatus);
    if (row.read_at === null) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'mark-all';
      button.textContent = 'Tandai dibaca';
      button.disabled = state.marking || state.status === 'loading';
      button.addEventListener('click', () => markNotificationsRead(row.id));
      content.appendChild(button);
    }
    item.append(content, time);
    container.appendChild(item);
  });
  const addMessage = message => {
    const p = document.createElement('p');
    p.className = 'notif-item';
    p.textContent = message;
    container.appendChild(p);
  };
  if (state.status === 'loading' || state.status === 'idle') addMessage('Memuat notifikasi akun dari database...');
  else if (state.status === 'error') addMessage(state.error);
  else if (!state.rows.length) addMessage('Belum ada notifikasi. Notifikasi dibuat setelah formulir berhasil disimpan; penilaian lama tidak membuat notifikasi baru.');
  if (state.status === 'error' || state.cursor !== null) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn-dark';
    button.textContent = state.status === 'error' ? 'Coba muat notifikasi lagi' : 'Muat notifikasi lebih lama';
    button.disabled = state.status === 'loading' || state.marking;
    button.addEventListener('click', () => loadNotifications({ more: state.status !== 'error' }));
    container.appendChild(button);
  }
}
async function markNotificationsRead(id = true) {
  const state = AppState.notifications;
  if (state.marking || AppState.profileStatus !== 'ready') return;
  const ctx = requestContext();
  state.marking = true;
  renderNotifications();
  try {
    responseData(await NotificationAPI.markRead(id === true || id === null ? { all: true } : { id }), 'Status baca gagal disimpan.');
    if (!isCurrent(ctx)) return;
    notificationVersion++;
    delete requests.notifications;
    await loadNotifications();
  } catch (error) {
    if (!isCurrent(ctx)) return;
    state.status = 'error';
    state.unread = null;
    state.error = `Status baca gagal disimpan: ${error.message}`;
    showToast(state.error, 'error');
  } finally {
    if (isCurrent(ctx)) { state.marking = false; renderNotifications(); }
  }
}

function renderProfilePage() {
  const container = document.getElementById('profile-content');
  if (!container) return;
  if (AppState.profileStatus !== 'ready' || !AppState.currentUser) {
    container.innerHTML = `<div class="card" style="padding:28px;text-align:center">${escapeHtml(AppState.profileStatus === 'error' ? AppState.profileError : 'Memuat profil terkini dari database...')}</div>`;
    return;
  }
  const user = AppState.currentUser;
  const displayName = user.displayName || user.umkm_name || user.email?.split('@')[0] || 'Pengguna';
  const roleLabel = user.role === 'employee' ? 'Pegawai UMKM' : 'Pemilik Usaha';
  const omzetNumber = Number(user.omzet);
  const hasOmzet = user.omzet !== null && user.omzet !== undefined && String(user.omzet).trim() !== '' && Number.isFinite(omzetNumber) && omzetNumber >= 0;
  const omzetLabel = hasOmzet
    ? new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(omzetNumber)
    : 'Belum diisi';

  container.innerHTML = `
    <div class="prof-grid">
      <div class="prof-card">
        <div class="prof-hero-head">
          <div class="prof-hero-user">
            <div class="prof-avatar">${escapeHtml(displayName.charAt(0).toUpperCase())}</div>
            <div>
              <h2 style="margin:0;font-size:19px;font-weight:800;color:var(--nusa-ink)">${escapeHtml(user.umkm_name || displayName)}</h2>
              <p style="margin:2px 0 0;font-size:12.5px;color:var(--nusa-muted)">${escapeHtml(user.email || '')}</p>
              <div class="prof-badges">
                <span class="prof-badge role">${escapeHtml(roleLabel)}</span>
                ${user.lokasi ? `<span class="prof-badge">${escapeHtml(user.lokasi)}</span>` : ''}
                ${user.sektor ? `<span class="prof-badge">${escapeHtml(user.sektor)}</span>` : ''}
              </div>
            </div>
          </div>
          <button type="button" class="btn-secondary" style="color:var(--nusa-error);border-color:#FECACA" onclick="showModal('logoutModal')">Keluar dari akun</button>
        </div>

        <h3 style="margin:0 0 2px;font-size:15px;font-weight:800;color:var(--nusa-ink)">Informasi Usaha</h3>
        <p style="margin:0 0 10px;font-size:12px;color:var(--nusa-muted)">Identitas yang terhubung dengan akun NusaMetrics Anda.</p>

        <div class="prof-row"><span>Nama UMKM</span><strong>${escapeHtml(user.umkm_name || '-')}</strong></div>
        <div class="prof-row"><span>Email Akun</span><strong>${escapeHtml(user.email || '-')}</strong></div>
        <div class="prof-row"><span>Lokasi Usaha</span><strong>${escapeHtml(user.lokasi || '-')}</strong></div>
        <div class="prof-row"><span>Sektor Usaha</span><strong>${escapeHtml(user.sektor || '-')}</strong></div>

        <div class="prof-omzet-box">
          <span>OMZET PER BULAN</span>
          <strong>${escapeHtml(omzetLabel)}</strong>
          <small>Berdasarkan informasi profil usaha Anda.</small>
        </div>
      </div>

      <div class="prof-card" style="align-self:start">
        <h3 style="margin:0 0 4px;font-size:15px;font-weight:800;color:var(--nusa-ink)">Langkah Berikutnya</h3>
        <p style="margin:0 0 14px;font-size:12px;color:var(--nusa-muted)">Lanjutkan evaluasi atau lihat gambaran kesehatan usaha.</p>
        <div style="display:grid;gap:10px">
          <button type="button" class="prof-action-tile" onclick="navigate('formdata')">
            <div>
              <strong>Isi Evaluasi</strong>
              <small>Kenali kondisi usaha Anda</small>
            </div>
            <span class="prof-action-arrow" aria-hidden="true">&#8594;</span>
          </button>
          <button type="button" class="prof-action-tile" onclick="navigate('home')">
            <div>
              <strong>Buka Dashboard</strong>
              <small>Lihat ringkasan hasil evaluasi</small>
            </div>
            <span class="prof-action-arrow" aria-hidden="true">&#8594;</span>
          </button>
        </div>
        <div class="prof-footer-note">NusaMetrics &middot; Kenali usaha. Ukur langkah. Tumbuh bersama.</div>
      </div>
    </div>`;
}

function inviteGeneratorHTML(suffix = '') {
  const sfx = suffix ? '-' + suffix : '';
  return `
  <div class="card">
    <h3 style="margin:0 0 6px;font-size:16px;font-weight:800">Undang Pegawai dengan Kode</h3>
    <p style="color:var(--nusa-muted);font-size:13px;margin:0 0 16px">Buat undangan personal untuk satu pegawai. Setiap kode terikat pada satu alamat email dan hanya dapat digunakan satu kali.</p>
    <div style="display:grid;gap:12px">
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px">
        <div>
          <label class="form-label" for="invite-lifetime${sfx}" style="display:block;font-size:12.5px;font-weight:700;margin-bottom:6px">Masa Berlaku</label>
          <select id="invite-lifetime${sfx}" style="width:100%;height:42px;padding:0 12px;border:1px solid var(--nusa-border);border-radius:10px;background:#fff;color:var(--nusa-ink)">
            <option value="1">1 Hari</option>
            <option value="3">3 Hari</option>
            <option value="7" selected>7 Hari</option>
            <option value="14">14 Hari</option>
            <option value="30">30 Hari</option>
          </select>
        </div>
        <div>
          <label class="form-label" for="invite-email${sfx}" style="display:block;font-size:12.5px;font-weight:700;margin-bottom:6px">Email Pegawai (opsional)</label>
          <input type="email" id="invite-email${sfx}" placeholder="pegawai@email.com" style="width:100%;height:42px;padding:0 12px;border:1px solid var(--nusa-border);border-radius:10px;background:#fff;color:var(--nusa-ink)">
        </div>
      </div>
      <div>
        <button type="button" class="btn-primary" id="btn-generate-invite${sfx}">Buat Undangan</button>
      </div>
      <div id="invite-result${sfx}" style="display:none;flex-direction:column;gap:8px;padding:14px;background:#F0FDFA;border:1px solid #CCFBF1;border-radius:10px">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
          <span><strong>Kode:</strong> <span class="mono" id="invite-code-out${sfx}">-</span></span>
          <button type="button" class="btn-secondary" id="btn-copy-code${sfx}" style="padding:6px 12px;font-size:12px">Salin Kode</button>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
          <span><strong>Magic Link:</strong> <span class="mono" id="invite-link-out${sfx}" style="font-size:11.5px;word-break:break-all">-</span></span>
          <button type="button" class="btn-secondary" id="btn-copy-link${sfx}" style="padding:6px 12px;font-size:12px">Salin Link</button>
        </div>
      </div>
    </div>
  </div>`;
}

function initInviteGenerator(suffix = '', historyTargetId = 'invite-history-wrap') {
  const sfx = suffix ? '-' + suffix : '';
  const btn = document.getElementById('btn-generate-invite' + sfx);
  const resultBox = document.getElementById('invite-result' + sfx);
  if (!btn) return;
  btn.addEventListener('click', async () => {
    const lifetime = parseInt(document.getElementById('invite-lifetime' + sfx)?.value || '7', 10);
    const email = document.getElementById('invite-email' + sfx)?.value.trim() || null;
    btn.disabled = true;
    const origText = btn.textContent;
    btn.textContent = 'Membuat...';
    try {
      const res = await InviteAPI.create({ lifetime_days: lifetime, invited_email: email });
      if (!res.ok || !res.data) {
        showToast(res.message || 'Gagal membuat kode undangan.', 'error');
        return;
      }
      const code = res.data.invite_code;
      const link = location.origin + location.pathname + '?invite=' + encodeURIComponent(code) + '#register';
      document.getElementById('invite-code-out' + sfx).textContent = code;
      document.getElementById('invite-link-out' + sfx).textContent = link;
      if (resultBox) resultBox.style.display = 'flex';
      document.getElementById('btn-copy-code' + sfx).onclick = () => copyText(code);
      document.getElementById('btn-copy-link' + sfx).onclick = () => copyText(link);
      await loadInviteHistory(historyTargetId);
      if (AppState.page === 'umkmsummary' && historyTargetId !== 'summary-invite-history') {
        await loadUmkmSummaryPage();
      }
      showToast('Kode undangan dibuat: ' + code, 'success');
    } catch (e) {
      showToast('Tidak dapat terhubung ke server.', 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = origText;
    }
  });
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    showToast('Disalin ke clipboard.', 'success');
  } catch (e) {
    showToast('Gagal menyalin.', 'error');
  }
}

async function revokeInviteCode(inviteId) {
  try {
    const res = await InviteAPI.revoke(inviteId);
    if (!res.ok) {
      showToast(res.message || 'Gagal mencabut kode undangan.', 'error');
      return;
    }
    showToast('Kode undangan dicabut.', 'success');
    await loadInviteHistory();
    if (AppState.page === 'umkmsummary') await loadUmkmSummaryPage();
  } catch {
    showToast('Gagal menghubungi server.', 'error');
  }
}

async function loadInviteHistory(targetId = 'invite-history-wrap') {
  const wrap = document.getElementById(targetId);
  if (!wrap) return;
  try {
    const res = await InviteAPI.list();
    if (!res.ok || !res.data?.rows) { wrap.innerHTML = ''; return; }
    const rows = res.data.rows;
    if (!rows.length) {
      wrap.innerHTML = '<div class="card"><h3>Riwayat Undangan</h3><p style="color:var(--nusa-muted);font-size:13px">Belum ada kode undangan dibuat.</p></div>';
      return;
    }
    const statusStyle = s => {
      if (s === 'aktif') return 'background:#F0FDFA;color:#0D9488';
      if (s === 'terpakai') return 'background:var(--nusa-accent-soft);color:var(--nusa-accent-deep)';
      return 'background:#FEF2F2;color:#DC2626';
    };
    wrap.innerHTML = `
      <div class="card">
        <h3 style="margin:0 0 12px;font-size:16px;font-weight:800">Riwayat Undangan</h3>
        <div style="overflow-x:auto">
          <table class="data-table">
            <thead><tr><th>Kode</th><th>Email</th><th>Berlaku Sampai</th><th>Status</th><th>Aksi</th></tr></thead>
            <tbody>
              ${rows.map(r => `
                <tr>
                  <td class="mono" style="font-weight:700">${escapeHtml(r.invite_code || '')}</td>
                  <td>${escapeHtml(r.invited_email || r.used_by_email || '-')}</td>
                  <td>${escapeHtml(formatTanggal(r.expires_at))}</td>
                  <td><span style="display:inline-block;padding:3px 10px;border-radius:999px;font-size:11px;font-weight:700;${statusStyle(r.status)}">${escapeHtml(r.status)}</span></td>
                  <td>
                    ${r.status === 'aktif' ? `
                      <div style="display:flex;gap:6px;flex-wrap:wrap">
                        <button type="button" class="btn-secondary" style="padding:4px 10px;font-size:11.5px" onclick="copyText('${escapeHtml(r.invite_code)}')">Salin</button>
                        <button type="button" class="btn-secondary" style="padding:4px 10px;font-size:11.5px;color:#DC2626;border-color:#FECACA" onclick="revokeInviteCode(${Number(r.id)})">Cabut</button>
                      </div>` : '<span style="color:var(--nusa-muted);font-size:12px">-</span>'}
                  </td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>`;
  } catch {
    wrap.innerHTML = '';
  }
}
function infoRow(icon, label, value) {
  return `<div class="profile-info-row" style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:12px;padding:10px 0;overflow-wrap:anywhere"><span>${escapeHtml(label)}</span><span>${escapeHtml(value)}</span></div>`;
}
function quickAction(icon, title, desc, action) {
  return `<button type="button" class="btn-dark" onclick="${escapeHtml(action)}"><strong>${escapeHtml(title)}</strong><span>${escapeHtml(desc)}</span></button>`;
}
function toggleDropdown(id, event) {
  document.querySelectorAll('.dropdown-menu').forEach(d => {
    if (d.id !== id) {
      d.classList.remove('show');
      const btn = document.querySelector(`[onclick*="toggleDropdown('${d.id}"]`);
      if (btn) btn.setAttribute('aria-expanded', 'false');
    }
  });
  const menu = document.getElementById(id);
  if (!menu) return;
  const open = menu.classList.toggle('show');
  const trigger = event?.currentTarget || document.querySelector(`[onclick*="toggleDropdown('${id}'"]`);
  if (trigger) trigger.setAttribute('aria-expanded', String(open));
}
function closeDropdownMenus() {
  document.querySelectorAll('.dropdown-menu').forEach(d => d.classList.remove('show'));
  document.querySelectorAll('[aria-expanded="true"]').forEach(el => el.setAttribute('aria-expanded', 'false'));
}
const modalFocus = new Map();
function showModal(id) {
  const modal = document.getElementById(id);
  if (!modal) return;
  document.querySelectorAll('.dropdown-menu').forEach(d => d.classList.remove('show'));
  modalFocus.set(id, document.activeElement);
  modal.classList.add('show');
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  const heading = modal.querySelector('.modal-title, h2, h3');
  if (heading) {
    if (!heading.id) heading.id = id + '-title';
    modal.setAttribute('aria-labelledby', heading.id);
  }
  modal.querySelector('button, [href], input, select, textarea, [tabindex="0"]')?.focus();
}
function hideModal(id) {
  document.getElementById(id)?.classList.remove('show');
  modalFocus.get(id)?.focus();
  modalFocus.delete(id);
}
document.addEventListener('click', event => {
  if (!event.target.closest('[onclick*="toggleDropdown"]') && !event.target.closest('.dropdown-menu')) {
    document.querySelectorAll('.dropdown-menu').forEach(d => d.classList.remove('show'));
  }
  if (event.target.classList.contains('modal-backdrop')) hideModal(event.target.id);
});
document.addEventListener('keydown', event => {
  const modal = document.querySelector('.modal-backdrop.show');
  if (event.key === 'Escape') {
    if (modal) hideModal(modal.id);
    document.querySelectorAll('.dropdown-menu').forEach(d => d.classList.remove('show'));
  }
  if (event.key === 'Tab' && modal) {
    const controls = [...modal.querySelectorAll('button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]')];
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  }
});
let toastTimer;
function showToast(message, type = '') {
  const toast = document.getElementById('toast');
  if (!toast) return;
  safeSet('toastMsg', message);
  const icon = toast.querySelector('svg');
  if (icon) icon.innerHTML = type === 'success' ? '<polyline points="20 6 9 17 4 12"/>' : '<circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16v1"/>';
  toast.className = 'show ' + type;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.className = ''; }, 3500);
}

const CATEGORY_THEMES = {
  'sangat-sehat': {
    key: 'sangat-sehat',
    label: 'SANGAT SEHAT',
    color: '#10B981',
    deep: '#047857',
    dark: '#064E3B',
    mid: '#065F46',
    soft: '#ECFDF5',
    line: '#A7F3D0',
    rgb: '16, 185, 129',
  },
  'sehat': {
    key: 'sehat',
    label: 'SEHAT',
    color: '#F59E0B',
    deep: '#B45309',
    dark: '#78350F',
    mid: '#92400E',
    soft: '#FFFBEB',
    line: '#FDE68A',
    rgb: '245, 158, 11',
  },
  'cukup-sehat': {
    key: 'cukup-sehat',
    label: 'CUKUP SEHAT',
    color: '#EF4444',
    deep: '#B91C1C',
    dark: '#7F1D1D',
    mid: '#991B1B',
    soft: '#FEF2F2',
    line: '#FECACA',
    rgb: '239, 68, 68',
  },
  'kurang-sehat': {
    key: 'kurang-sehat',
    label: 'KURANG SEHAT',
    color: '#B91C1C',
    deep: '#7F1D1D',
    dark: '#450A0A',
    mid: '#7F1D1D',
    soft: '#FEF2F2',
    line: '#FCA5A5',
    rgb: '185, 28, 28',
  },
};

function normalizeCategoryKey(category) {
  const c = String(category || '').trim().toLowerCase();
  if (!c || c === '-' || c.includes('belum')) return null;
  if (c.includes('kurang') || c.includes('perlu perhatian') || c.includes('buruk') || c.includes('kritis')) return 'kurang-sehat';
  if (c.includes('cukup')) return 'cukup-sehat';
  if (c.includes('sangat')) return 'sangat-sehat';
  if (c.includes('sehat') || c.includes('baik')) return 'sehat';
  return null;
}

function getCategoryTheme(category, fallbackScore = null) {
  const key = normalizeCategoryKey(category);
  if (key && CATEGORY_THEMES[key]) return CATEGORY_THEMES[key];
  const score = numberOrNull(fallbackScore);
  if (score === null) return null;
  if (score >= 4.0) return CATEGORY_THEMES['sangat-sehat'];
  if (score >= 3.0) return CATEGORY_THEMES['sehat'];
  if (score >= 2.0) return CATEGORY_THEMES['cukup-sehat'];
  return CATEGORY_THEMES['kurang-sehat'];
}

function getCategoryColor(category, fallbackScore = null) {
  return getCategoryTheme(category, fallbackScore)?.color || '#2563EB';
}

function hasValidHealthData(entry) {
  if (!entry) return false;
  return Boolean(normalizeCategoryKey(entry.health_category)) || numberOrNull(entry.score_on_5) !== null;
}

function getResolvedAccountHealth() {
  const umkmLatest = AppState.myUmkmData?.latest_result;
  if (hasValidHealthData(umkmLatest)) return umkmLatest;
  const summaryLatest = AppState.mySummary?.latest;
  if (hasValidHealthData(summaryLatest)) return summaryLatest;
  const ownerSub = AppState.myUmkmData?.owner_submission;
  if (ownerSub && Number(ownerSub.validation_pass) === 1 && hasValidHealthData(ownerSub)) return ownerSub;
  if (hasValidHealthData(AppState.lastSubmittedHealth)) return AppState.lastSubmittedHealth;
  return null;
}

function getActiveAccountTheme() {
  const resolved = getResolvedAccountHealth();
  if (!resolved) return null;
  return getCategoryTheme(resolved.health_category, resolved.score_on_5);
}

function resetCategoryTheme() {
  const root = document.getElementById('dashboard-app');
  const body = document.body;
  [root, body].forEach(el => {
    if (!el || !el.dataset) return;
    delete el.dataset.healthTheme;
  });
}

function applyCategoryTheme(categoryOverride, fallbackScore = null) {
  const root = document.getElementById('dashboard-app');
  const body = document.body;
  // Never allow subpages without published results to wipe an existing account theme.
  const explicitTheme = categoryOverride !== undefined
    ? getCategoryTheme(categoryOverride, fallbackScore)
    : null;
  const theme = explicitTheme || getActiveAccountTheme();
  [root, body].forEach(el => {
    if (!el || !el.dataset) return;
    if (theme) el.dataset.healthTheme = theme.key;
    else delete el.dataset.healthTheme;
  });
  return theme;
}

function categoryColors() {
  const colors = {
    'SANGAT SEHAT': '#10B981',
    'SEHAT': '#F59E0B',
    'CUKUP SEHAT': '#EF4444',
    'KURANG SEHAT': '#B91C1C',
    'SANGAT BAIK': '#10B981',
    'BAIK': '#F59E0B',
    'CUKUP': '#EF4444',
    'PERLU PERHATIAN': '#B91C1C',
    'BURUK': '#B91C1C',
  };
  return AppState.categoryCounts.map(row => colors[String(row.health_category || '').toUpperCase()] ?? '#64748B');
}
function destroyChart(id) {
  if (typeof Chart !== 'undefined') {
    const canvas = document.getElementById(id);
    const existing = canvas ? Chart.getChart(canvas) : null;
    if (existing) existing.destroy();
  }
  if (CHARTS[id]) window[CHARTS[id]] = null;
}
function createChart(id, config) {
  destroyChart(id);
  const canvas = document.getElementById(id);
  if (!canvas || typeof Chart === 'undefined') return null;
  Chart.defaults.color = '#475569';
  Chart.defaults.borderColor = '#E2E8F0';
  Chart.defaults.scale.ticks.color = '#64748B';
  const chart = new Chart(canvas, config);
  window[CHARTS[id]] = chart;
  return chart;
}
function chartOptions(max = 5) {
  return {
    responsive: true,
    animation: false,
    plugins: { legend: { display: false } },
    scales: { y: { beginAtZero: true, ...(max === null ? {} : { max }), ticks: max === null ? { precision: 0 } : { stepSize: 1 } }, x: { grid: { display: false } } },
  };
}
function initHomeCharts() {
  const s = AppState.mySummary;
  const score = numberOrNull(s?.latest?.score_on_5);
  const theme = applyCategoryTheme();
  const chartAccent = theme ? theme.color : (score === null ? '#2563EB' : scoreColor(score));
  // Donut = gauge skor UMKM (skala 0–5), bukan distribusi kategori
  createChart('donutChart', {
    type: 'doughnut',
    data: {
      labels: ['Skor', 'Sisa'],
      datasets: [{
        data: score === null ? [0, 5] : [score, Math.max(0, 5 - score)],
        backgroundColor: score === null
          ? ['#E2E8F0', '#F1F5F9']
          : [chartAccent, '#EEF2F7'],
        borderWidth: 0,
        circumference: 360,
        cutout: '76%',
      }],
    },
    options: {
      responsive: true, maintainAspectRatio: false, animation: false,
      plugins: { legend: { display: false }, tooltip: { enabled: false } },
    },
  });
  // Bar = 6 faktor UMKM (gabungan owner + pegawai)
  createChart('barChart', {
    type: 'bar',
    data: {
      labels: FACTORS.map(f => f.key.toUpperCase()),
      datasets: [{
        label: 'Skor faktor /5',
        data: FACTORS.map(f => numberOrNull(s?.aggregate?.['avg_' + f.key])),
        backgroundColor: theme ? theme.color : '#2563EB',
        borderRadius: 6,
        maxBarThickness: 42,
      }],
    },
    options: chartOptions(),
  });
  AppState.chartsInit.home = true;
}

// Warna skor kategori: >=4.0 #10B981, >=3.0 #F59E0B, >=2.0 #EF4444, <2.0 #B91C1C
function scoreColor(score) {
  if (score === null || score === undefined) return '#94A3B8';
  if (score >= 4.0) return '#10B981';
  if (score >= 3.0) return '#F59E0B';
  if (score >= 2.0) return '#EF4444';
  return '#B91C1C';
}
function initSpiderChart() {
  const vals = aggregateFactors().map(f => f.value);
  const theme = getActiveAccountTheme();
  const accent = theme ? theme.color : '#2563EB';
  const fillBg = theme ? `rgba(${theme.rgb}, 0.16)` : 'rgba(37,99,235,0.14)';
  createChart('spiderChart', {
    type: 'radar',
    data: {
      labels: FACTORS.map(f => f.key.toUpperCase()),
      datasets: [
        {
          label: 'Skor Aktual (/5)',
          data: vals,
          borderColor: accent,
          backgroundColor: fillBg,
          pointBackgroundColor: accent,
          borderWidth: 2,
          spanGaps: false,
        },
        {
          label: 'Titik Tengah Skala (2,5)',
          data: [2.5, 2.5, 2.5, 2.5, 2.5, 2.5],
          borderColor: '#94A3B8',
          backgroundColor: 'transparent',
          borderDash: [5, 5],
          pointRadius: 0,
          borderWidth: 1.5,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      scales: { r: { min: 0, max: 5, ticks: { stepSize: 1 } } },
      plugins: { legend: { display: false } },
    },
  });
  AppState.chartsInit.factor = true;
}
function initDistCharts() {
  if (AppState.listStatus !== 'ready') return;
  const canvas = document.getElementById('histChart');
  if (!canvas) return;
  window.histChartInst = createChart('histChart', {
    type: 'bar',
    data: {
      labels: Array.from({ length: 10 }, (_, i) => `${(i * 0.5).toFixed(1)} ≤ x ${i === 9 ? '≤' : '<'} ${((i + 1) * 0.5).toFixed(1)}`),
      datasets: [{ label: 'Jumlah penilaian sesuai filter', data: updateDistributionUI(), backgroundColor: '#5cc8ff' }],
    },
    options: chartOptions(null),
  });
  AppState.chartsInit.distribution = true;
}
function initCompCharts() {
  AppState.chartsInit.comparison = true;
}
function renderActiveCharts() {
  try {
    if (AppState.page === 'home' && !AppState.chartsInit.home) initHomeCharts();
    if (AppState.page === 'factor' && !AppState.chartsInit.factor) initSpiderChart();
    if (AppState.page === 'distribution' && !AppState.chartsInit.distribution) initDistCharts();
    if (AppState.page === 'comparison') initCompCharts();
  } catch (error) {
    const el = document.getElementById('dashboard-data-status');
    if (el) { el.hidden = false; el.textContent = `Grafik gagal ditampilkan: ${error.message}. Data tabel tetap tersedia.`; }
  }
}
function updateExistingCharts() {
  // Jika mode UMKM sendiri ATAU data my_summary sudah ready → update tanpa destroy
  if (AppState.myScoped || AppState.mySummaryStatus === 'ready') {
    updateMyScopedCharts();
    if (AppState.listStatus !== 'ready') {
      destroyChart('histChart');
      AppState.chartsInit.distribution = false;
    }
    return;
  }
  // Mode admin/global: hanya update kalau statsStatus ready, jika tidak destroy
  if (AppState.statsStatus !== 'ready') {
    ['donutChart', 'barChart', 'spiderChart'].forEach(destroyChart);
    AppState.chartsInit.home = false;
    AppState.chartsInit.factor = false;
  } else {
    const theme = getActiveAccountTheme();
    const chartAccent = theme ? theme.color : '#2563EB';
    if (window.donutChartInst) {
      const score = numberOrNull(AppState.mySummary?.latest?.score_on_5);
      window.donutChartInst.data.datasets[0].data = score === null ? [0, 5] : [score, Math.max(0, 5 - score)];
      window.donutChartInst.data.datasets[0].backgroundColor = score === null
        ? ['#E2E8F0', '#F1F5F9']
        : [theme ? theme.color : scoreColor(score), '#EEF2F7'];
      window.donutChartInst.update('none');
    }
    if (window.barChartInst) {
      window.barChartInst.data.datasets[0].data = FACTORS.map(f => numberOrNull(AppState.mySummary?.aggregate?.['avg_' + f.key]));
      window.barChartInst.data.datasets[0].backgroundColor = chartAccent;
      window.barChartInst.update('none');
    }
    if (window.spiderChartInst) {
      window.spiderChartInst.data.datasets[0].data = aggregateFactors().map(f => f.value);
      window.spiderChartInst.data.datasets[0].borderColor = chartAccent;
      window.spiderChartInst.data.datasets[0].pointBackgroundColor = chartAccent;
      window.spiderChartInst.data.datasets[0].backgroundColor = theme ? `rgba(${theme.rgb}, 0.16)` : 'rgba(37,99,235,0.14)';
      window.spiderChartInst.update('none');
    }
  }
  if (AppState.listStatus !== 'ready') {
    destroyChart('histChart');
    AppState.chartsInit.distribution = false;
  }
}
// Update chart yang datanya dari my_summary (mode UMKM sendiri) tanpa destroy.
function updateMyScopedCharts() {
  const theme = applyCategoryTheme();
  const chartAccent = theme ? theme.color : '#2563EB';
  if (window.donutChartInst) {
    const score = numberOrNull(AppState.mySummary?.latest?.score_on_5);
    window.donutChartInst.data.datasets[0].data = score === null ? [0, 5] : [score, Math.max(0, 5 - score)];
    window.donutChartInst.data.datasets[0].backgroundColor = score === null
      ? ['#E2E8F0', '#F1F5F9']
      : [theme ? theme.color : scoreColor(score), '#EEF2F7'];
    window.donutChartInst.update('none');
  }
  if (window.barChartInst) {
    window.barChartInst.data.datasets[0].data = FACTORS.map(f => numberOrNull(AppState.mySummary?.aggregate?.['avg_' + f.key]));
    window.barChartInst.data.datasets[0].backgroundColor = chartAccent;
    window.barChartInst.update('none');
  }
  if (window.spiderChartInst) {
    window.spiderChartInst.data.datasets[0].data = aggregateFactors().map(f => f.value);
    window.spiderChartInst.data.datasets[0].borderColor = chartAccent;
    window.spiderChartInst.data.datasets[0].pointBackgroundColor = chartAccent;
    window.spiderChartInst.data.datasets[0].backgroundColor = theme ? `rgba(${theme.rgb}, 0.16)` : 'rgba(37,99,235,0.14)';
    window.spiderChartInst.update('none');
  }
}
/* =====================================================================
   RINGKASAN "UMKM SAYA" (home + halaman Ringkasan UMKM)
   Data dari GET /api.php?action=my_summary
   ===================================================================== */

function formatTanggal(value) {
  if (!value) return '-';
  const d = new Date(String(value).replace(' ', 'T'));
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 10);
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

function categoryBadgeClass(category) {
  const key = normalizeCategoryKey(category);
  if (key === 'sangat-sehat') return 'excellent';
  if (key === 'sehat') return 'good';
  if (key === 'cukup-sehat') return 'warn';
  if (key === 'kurang-sehat') return 'critical';
  return '';
}

async function loadMySummary(force = false) {
  if (!force && AppState.mySummaryStatus === 'ready') return AppState.mySummary;
  AppState.mySummaryStatus = 'loading';
  AppState.mySummaryError = '';
  try {
    const res = await DashboardAPI.getMySummary();
    if (!res.ok) throw new Error(res.message || 'Ringkasan gagal dimuat.');
    AppState.mySummary = res.data;
    AppState.mySummaryStatus = 'ready';
    applyCategoryTheme();
    return AppState.mySummary;
  } catch (error) {
    AppState.mySummary = null;
    AppState.mySummaryStatus = 'error';
    AppState.mySummaryError = error.message;
    applyCategoryTheme();
    return null;
  }
}

const FACTOR_ACTION_PLANS = {
  ins: {
    label: 'Sumber Daya (INS)',
    steps: [
      'Catat arus kas masuk-keluar harian secara terpisah dari keuangan pribadi.',
      'Susun anggaran pengadaan bahan dan perlengkapan prioritas setiap bulan.',
      'Petakan kebutuhan kapasitas tim serta pelatihan kerja dasar.'
    ],
    indicator: 'Arus kas usaha tercatat rapi dan kesiapan alat kerja meningkat.'
  },
  ldi: {
    label: 'Kepemimpinan (LDI)',
    steps: [
      'Tetapkan target kerja mingguan yang jelas bersama tim.',
      'Lakukan evaluasi singkat rutin setiap pekan untuk membahas kendala.',
      'Delegasikan tugas harian dengan pembagian tanggung jawab yang tertulis.'
    ],
    indicator: 'Koordinasi pemilik-pegawai berjalan lebih terarah.'
  },
  weq: {
    label: 'Proses (WEQ)',
    steps: [
      'Dokumentasikan alur kerja utama dari penerimaan pesanan hingga pengiriman.',
      'Identifikasi titik hambatan yang paling sering memicu keterlambatan.',
      'Standarkan pemeriksaan kualitas sebelum produk sampai ke pelanggan.'
    ],
    indicator: 'Waktu proses lebih stabil dan kesalahan kerja berkurang.'
  },
  ov: {
    label: 'Budaya (OV)',
    steps: [
      'Sepakati nilai kerja utama seperti ketepatan waktu dan tanggung jawab.',
      'Buka ruang masukan dua arah antara pemilik dan pegawai.',
      'Berikan apresiasi berkala atas pencapaian dan inisiatif tim.'
    ],
    indicator: 'Keterlibatan tim meningkat dalam menjaga standar kerja.'
  },
  ops: {
    label: 'Inovasi & Operasional (OPS)',
    steps: [
      'Rapikan pencatatan transaksi harian, stok, dan jadwal produksi.',
      'Uji satu perbaikan kecil pada produk atau layanan setiap bulan.',
      'Pantau kepuasan pelanggan untuk bahan penyesuaian operasional.'
    ],
    indicator: 'Operasional harian lancar dan inovasi terukur dijalankan.'
  },
  ect: {
    label: 'Eksternal (ECT)',
    steps: [
      'Kumpulkan umpan balik pelanggan aktif secara konsisten.',
      'Siapkan minimal dua pemasok cadangan untuk bahan baku utama.',
      'Perluas saluran pemasaran digital maupun kemitraan lokal.'
    ],
    indicator: 'Risiko ketergantungan pemasok turun dan jangkauan pasar bertambah.'
  }
};

function getFactorRecommendation(row) {
  const key = (row.lowestFactor || row.lowest_factor || '').toLowerCase();
  const plan = FACTOR_ACTION_PLANS[key] || FACTOR_ACTION_PLANS.ops;
  return {
    factorKey: key || 'ops',
    factorLabel: plan.label,
    steps: plan.steps,
    indicator: plan.indicator,
    headline: plan.steps[0],
  };
}

async function loadLeaderboardData(force = false) {
  if (!force && AppState.leaderboardStatus === 'ready' && AppState.leaderboardRows.length) {
    return AppState.leaderboardRows;
  }
  AppState.leaderboardStatus = 'loading';
  try {
    const res = await DashboardAPI.getLeaderboard();
    if (!res.ok || !res.data) throw new Error(res.message || 'Gagal memuat leaderboard.');
    const rawRows = Array.isArray(res.data.rows) ? res.data.rows : [];
    const rows = rawRows.map((r, i) => {
      const fScores = r.factor_scores || {};
      const factors = {
        ins: numberOrNull(fScores.INS),
        ldi: numberOrNull(fScores.LDI),
        weq: numberOrNull(fScores.WEQ),
        ov: numberOrNull(fScores.OV),
        ops: numberOrNull(fScores.OPS),
        ect: numberOrNull(fScores.ECT),
      };
      const score = numberOrNull(r.score_on_5);
      const lowKey = String(r.lowest_factor || lowestFactor(factors) || 'ops').toLowerCase();
      return {
        umkm_id: r.umkm_id,
        id: r.id_umkm || ('UMKM' + r.umkm_id),
        nama: r.umkm_name || 'UMKM',
        name: r.umkm_name || 'UMKM',
        lokasi: r.lokasi || '-',
        location: r.lokasi || '-',
        sektor: r.sektor || '-',
        sector: r.sektor || '-',
        scoreOn5: score,
        avgScore: score ?? 0,
        category: r.health_category || 'Belum dievaluasi',
        respondentCount: Number(r.respondent_count || 0),
        periodName: r.period_name || res.data.period_name || 'Periode Aktif',
        calculatedAt: r.calculated_at || null,
        isCurrentUmkm: Boolean(r.is_current_umkm),
        rank: r.rank ?? (score !== null ? i + 1 : null),
        factors,
        lowestFactor: lowKey,
        lowestFactorName: r.lowest_factor_name || (FACTOR_ACTION_PLANS[lowKey]?.label || lowKey.toUpperCase()),
      };
    });
    AppState.leaderboardRows = rows;
    AppState.leaderboardMeta = {
      periodName: res.data.period_name || 'Periode Aktif',
      total: res.data.total ?? rows.length,
      rankedTotal: res.data.ranked_total ?? rows.filter(r => r.scoreOn5 !== null).length,
      currentUmkmId: res.data.current_umkm_id,
      currentRank: res.data.current_rank,
    };
    AppState.leaderboardStatus = 'ready';
    return rows;
  } catch (err) {
    AppState.leaderboardStatus = 'error';
    return [];
  }
}

function renderHomeSummary() {
  const s = AppState.mySummary;
  const user = AppState.currentUser;
  const ready = AppState.mySummaryStatus === 'ready';
  const umkm = s?.umkm || user;
  const latest = s?.latest;
  const agg = s?.aggregate;

  safeSet('home-umkm-name', umkm?.umkm_name || (ready ? 'UMKM Anda' : 'Memuat...'));
  const dbStatus = document.getElementById('database-status');
  if (dbStatus) {
    if (ready || AppState.mySummaryStatus === 'error') {
      dbStatus.hidden = true;
      dbStatus.style.display = 'none';
    }
  }
  const loc = [umkm?.lokasi, umkm?.sektor].filter(Boolean).join(' • ');
  safeSet('home-umkm-location', loc || 'Identitas usaha Anda');
  safeSet('home-scope-name', umkm?.umkm_name || 'UMKM Saya');

  const score = numberOrNull(latest?.score_on_5);
  const theme = applyCategoryTheme();

  const scoreEl = document.getElementById('home-health-score');
  if (scoreEl) {
    scoreEl.innerHTML = (score === null ? '-' : formatNumber(score)) + ' <small>/ 5</small>';
    scoreEl.style.color = theme ? theme.color : '';
  }

  const catEl = document.getElementById('home-health-category');
  if (catEl) {
    catEl.textContent = latest?.health_category || (ready ? 'Belum dievaluasi' : 'Memuat...');
    catEl.className = 'home-info-value home-category-value' + (theme ? ` is-badge theme-${theme.key}` : '');
    catEl.style.color = '';
  }
  safeSet('home-last-evaluation', latest?.submitted_at ? formatTanggal(latest.submitted_at) : '-');
  safeSet('donut-total', score === null ? '-' : formatNumber(score));
  safeSet('home-score-caption', score === null
    ? 'Lengkapi evaluasi pemilik dan pegawai pada periode aktif untuk melihat skor gabungan.'
    : `Skor kesehatan usaha Anda berada pada kategori ${latest?.health_category || '-'}.`);

  const pairs = FACTORS.map(f => ({ ...f, val: numberOrNull(agg?.['avg_' + f.key]) })).filter(f => f.val !== null);
  pairs.sort((a, b) => a.val - b.val);
  safeSet('home-strength-text', pairs.length
    ? `${pairs[pairs.length - 1].label} (${formatNumber(pairs[pairs.length - 1].val)}/5) menjadi faktor terkuat usaha Anda.`
    : 'Menunggu data evaluasi.');
  safeSet('home-priority-text', pairs.length
    ? `${pairs[0].label} (${formatNumber(pairs[0].val)}/5) perlu menjadi fokus pengembangan berikutnya.`
    : 'Menunggu data evaluasi.');
}

async function renderOwnerDistribution() {
  const page = document.getElementById('page-distribution');
  if (!page) return;
  page.innerHTML = '<div class="summary-loading-state" role="status"><span class="summary-loading-spinner" aria-hidden="true"></span><span><strong>Memuat tren kesehatan usaha</strong><small>Mengambil riwayat evaluasi antar periode...</small></span></div>';

  let rows = [];
  try {
    const res = await DashboardAPI.getPeriodHistory();
    if (res.ok && Array.isArray(res.data)) rows = res.data;
    AppState.periodHistoryRows = rows;
  } catch {
    rows = [];
  }

  const scored = rows.filter(r => r.score_on_5 !== null && r.score_on_5 !== undefined);
  const latest = scored[0] || rows[0] || null;
  const bestScore = scored.length ? Math.max(...scored.map(r => Number(r.score_on_5))) : null;
  const prev = scored.length >= 2 ? Number(scored[1].score_on_5) : null;
  const delta = latest?.score_on_5 != null && prev != null ? Number(latest.score_on_5) - prev : null;
  const chronological = [...rows].reverse();

  page.innerHTML = `
    <div class="dist-hero">
      <div class="dist-hero-copy">
        <span class="umkm-eyebrow">NUSAMETRICS / TREN PERKEMBANGAN</span>
        <h1>Perkembangan Kesehatan Usaha</h1>
        <p>Pantau perubahan skor kesehatan UMKM Anda dari satu periode evaluasi ke periode berikutnya.</p>
      </div>
      <div class="umkm-hero-actions">
        <span style="display:inline-flex;align-items:center;padding:8px 12px;border:1px solid rgba(255,255,255,0.35);border-radius:10px;background:rgba(255,255,255,0.12);color:#fff;font-size:11px;font-weight:800;letter-spacing:.6px">SKALA 0–5</span>
        <button type="button" class="btn-primary" onclick="navigate('formdata')">Isi Evaluasi</button>
      </div>
    </div>

    <div class="dist-kpi-grid">
      <article class="dist-kpi-card"><div class="umkm-kpi-top"><span>Skor Terbaru</span></div><strong>${latest?.score_on_5 != null ? formatNumber(latest.score_on_5) + '<span>/5</span>' : '-'}</strong><small>${escapeHtml(latest?.period_name || 'Belum ada periode')}</small></article>
      <article class="dist-kpi-card"><div class="umkm-kpi-top"><span>Skor Terbaik</span></div><strong>${bestScore !== null ? formatNumber(bestScore) + '<span>/5</span>' : '-'}</strong><small>Sepanjang riwayat periode</small></article>
      <article class="dist-kpi-card"><div class="umkm-kpi-top"><span>Total Periode</span></div><strong>${rows.length}</strong><small>Periode evaluasi tercatat</small></article>
      <article class="dist-kpi-card"><div class="umkm-kpi-top"><span>Perubahan Skor</span></div><strong>${delta === null ? '-' : (delta >= 0 ? '+' : '') + formatNumber(delta)}</strong><small>Dibanding periode sebelumnya</small></article>
    </div>

    <div class="cmp-double-grid">
      <div class="umkm-panel">
        <div class="umkm-panel-heading"><div><span class="umkm-section-kicker">GRAFIK PERIODE</span><h2>Tren skor kesehatan</h2><p>Pergerakan skor gabungan 0-5 pada setiap periode evaluasi.</p></div></div>
        <div style="height:230px;position:relative"><canvas id="distTrendChart"></canvas></div>
      </div>
      <div class="umkm-panel">
        <div class="umkm-panel-heading"><div><span class="umkm-section-kicker">RINGKASAN</span><h2>Insight perkembangan</h2><p>Ringkasan evaluasi lintas periode untuk usaha Anda.</p></div></div>
        <div class="cmp-insight-list">
          <div class="cmp-insight-item"><div class="cmp-insight-icon">1</div><div><b>Status Periode Terbaru</b><span>${latest?.score_on_5 != null ? `Skor ${formatNumber(latest.score_on_5)}/5 (${escapeHtml(latest.health_category || '-')}) pada ${escapeHtml(latest.period_name)}.` : 'Periode aktif belum memiliki skor gabungan.'}</span></div></div>
          <div class="cmp-insight-item"><div class="cmp-insight-icon">2</div><div><b>Konsistensi Evaluasi</b><span>Total ${rows.length} periode tercatat, dengan ${scored.length} periode selesai terhitung.</span></div></div>
          <div class="cmp-insight-item"><div class="cmp-insight-icon">3</div><div><b>Langkah Berikutnya</b><span>${delta !== null && delta < 0 ? 'Terjadi penurunan dibanding periode lalu. Periksa faktor terendah di Profil Faktor.' : 'Pertahankan pengisian rutin bersama tim pada periode aktif.'}</span></div></div>
        </div>
        <div class="dist-reading-note">
          <strong>CARA MEMBACA</strong>
          Skor sementara dapat berubah ketika responden lain menyelesaikan evaluasi. Skor final menjadi hasil resmi periode tersebut. Grafik hanya menampilkan riwayat UMKM yang terhubung ke akun Anda.
        </div>
      </div>
    </div>

    <div class="umkm-table-card" style="margin-top:4px">
      <h3 style="margin:4px 0 12px;font-size:16px;font-weight:800">Riwayat evaluasi</h3>
      <div class="umkm-table-scroll">
        <table class="data-table">
          <thead><tr><th>Periode</th><th>Status</th><th>Skor</th><th>Kategori</th><th>Responden</th><th>Mulai Periode</th></tr></thead>
          <tbody>
            ${rows.length ? rows.map(r => `
              <tr>
                <td style="font-weight:700">${escapeHtml(r.period_name)}</td>
                <td>${escapeHtml(r.period_status === 'open' ? 'Buka' : 'Ditutup')}</td>
                <td class="mono" style="font-weight:700">${r.score_on_5 != null ? formatNumber(r.score_on_5) + ' / 5' : '-'}</td>
                <td>${escapeHtml(r.health_category || 'Menunggu kelengkapan')}</td>
                <td>${Number(r.respondent_count || 0)}</td>
                <td>${formatTanggal(r.started_at)}</td>
              </tr>`).join('') : '<tr><td colspan="6" style="text-align:center;padding:24px">Belum ada riwayat periode evaluasi.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
    <div class="page-footer"><div>&copy; 2026 NusaMetrics. All rights reserved.</div><div class="footer-links"><a class="footer-link" href="#page-help" onclick="event.preventDefault();navigate('help')">Pusat Bantuan</a><a class="footer-link" href="#privacy" onclick="event.preventDefault();showModal('privacyModal')">Kebijakan Privasi</a></div></div>`;

  const canvas = document.getElementById('distTrendChart');
  if (canvas && typeof Chart !== 'undefined') {
    const existing = Chart.getChart(canvas);
    if (existing) existing.destroy();
    new Chart(canvas, {
      type: 'line',
      data: {
        labels: chronological.map(r => r.period_name),
        datasets: [{
          label: 'Skor Kesehatan (/5)',
          data: chronological.map(r => numberOrNull(r.score_on_5)),
          borderColor: getActiveAccountTheme()?.color || '#2563EB',
          backgroundColor: getActiveAccountTheme() ? `rgba(${getActiveAccountTheme().rgb}, 0.12)` : 'rgba(37,99,235,0.12)',
          fill: true,
          tension: 0.3,
          pointRadius: 5,
          pointBackgroundColor: getActiveAccountTheme()?.color || '#2563EB',
          spanGaps: true,
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        scales: { y: { min: 0, max: 5, ticks: { stepSize: 1 } } },
        plugins: { legend: { display: false } },
      }
    });
  }
}

async function renderComparisonPage() {
  const page = document.getElementById('page-comparison');
  if (!page) return;
  const rows = AppState.leaderboardRows || [];
  const meta = AppState.leaderboardMeta || {};
  const scoredRows = rows.filter(r => r.scoreOn5 !== null);
  const mine = rows.find(r => r.isCurrentUmkm) || null;
  const topRow = scoredRows[0] || null;
  const natAvg = scoredRows.length ? scoredRows.reduce((s, r) => s + r.scoreOn5, 0) / scoredRows.length : null;
  const sectorRows = mine ? scoredRows.filter(r => r.sektor === mine.sektor) : [];
  const secAvg = sectorRows.length ? sectorRows.reduce((s, r) => s + r.scoreOn5, 0) / sectorRows.length : natAvg;
  const sectorSorted = [...sectorRows].sort((a, b) => b.scoreOn5 - a.scoreOn5);
  const secRank = mine && mine.scoreOn5 !== null ? (sectorSorted.findIndex(r => r.umkm_id === mine.umkm_id) + 1) : null;
  const diffFromAvg = (mine?.scoreOn5 != null && natAvg !== null) ? (mine.scoreOn5 - natAvg) : null;

  const avgFactors = key => {
    const vals = scoredRows.map(r => r.factors[key]).filter(v => v !== null);
    return vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : 0;
  };
  const secAvgFactors = key => {
    const vals = sectorRows.map(r => r.factors[key]).filter(v => v !== null);
    return vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : avgFactors(key);
  };

  const pillCls = diffFromAvg === null ? '' : diffFromAvg >= 0 ? 'good' : 'warn';
  const pillText = diffFromAvg === null ? 'Menunggu skor gabungan' : diffFromAvg >= 0 ? 'Di atas rata-rata' : 'Di bawah rata-rata';
  const myRankedFactors = mine
    ? FACTORS.map(f => ({ ...f, val: mine.factors[f.key] })).filter(f => f.val !== null).sort((a, b) => a.val - b.val)
    : [];
  const topFactors = myRankedFactors.length ? myRankedFactors[myRankedFactors.length - 1] : null;
  const lowFactors = myRankedFactors.length ? myRankedFactors[0] : null;

  page.innerHTML = `
    <div class="cmp-hero">
      <div class="cmp-hero-copy">
        <span class="umkm-eyebrow">NUSAMETRICS / BENCHMARKING UMKM</span>
        <h1>Perbandingan <span>Kinerja UMKM</span></h1>
        <p>Bandingkan posisi skor kesehatan usaha Anda terhadap sektor yang sama dan keseluruhan UMKM pada ${escapeHtml(meta.periodName ? (meta.periodName.toLowerCase().startsWith('periode') ? meta.periodName : 'periode ' + meta.periodName) : 'periode aktif')}.</p>
      </div>
      <div class="umkm-hero-actions">
        <button type="button" class="btn-secondary" onclick="navigate('factor')">Profil Faktor</button>
        <button type="button" class="btn-primary" onclick="navigate('formdata')">Isi Evaluasi</button>
      </div>
    </div>

    <div class="cmp-kpi-grid">
      <article class="cmp-kpi kpi-blue"><div class="umkm-kpi-top"><span>Peringkat Anda</span></div><strong>${meta.currentRank ? '#' + meta.currentRank : '-'}</strong><small>Dari ${meta.rankedTotal || 0} UMKM terperingkat</small></article>
      <article class="cmp-kpi kpi-green"><div class="umkm-kpi-top"><span>Skor Usaha Anda</span></div><strong>${mine?.scoreOn5 != null ? formatNumber(mine.scoreOn5) : '-'}<small style="font-size:13px">/5</small></strong><small>${escapeHtml(mine?.category || 'Belum ada skor')}</small></article>
      <article class="cmp-kpi kpi-navy"><div class="umkm-kpi-top"><span>Rata-rata Seluruh UMKM</span></div><strong>${natAvg !== null ? formatNumber(natAvg) : '-'}<small style="font-size:13px">/5</small></strong><small>Benchmark lintas sektor</small></article>
      <article class="cmp-kpi kpi-orange"><div class="umkm-kpi-top"><span>Total UMKM Dinilai</span></div><strong>${meta.rankedTotal || 0}</strong><small>Dari ${rows.length} UMKM terdaftar</small></article>
    </div>

    <div class="cmp-benchmark-grid">
      <div class="cmp-benchmark-panel">
        <div class="cmp-bench-head">
          <div><h3>Posisi UMKM Anda</h3><p>Perbandingan langsung skor Anda dengan rata-rata sektor dan seluruh UMKM.</p></div>
          <span class="cmp-pill ${pillCls}">${pillText}</span>
        </div>
        <div class="cmp-score-stack">
          <div class="cmp-score-row">
            <div><strong>${escapeHtml(mine?.nama || 'UMKM Anda')}</strong><small>Skor usaha Anda</small></div>
            <div class="cmp-score-track"><i style="--bar:${getActiveAccountTheme()?.color || '#2563EB'};width:${mine?.scoreOn5 != null ? (mine.scoreOn5 / 5 * 100) : 0}%"></i></div>
            <b>${mine?.scoreOn5 != null ? formatNumber(mine.scoreOn5) : '-'}</b>
          </div>
          <div class="cmp-score-row">
            <div><strong>Rata-rata Sektor</strong><small>${escapeHtml(mine?.sektor || 'Semua sektor')}</small></div>
            <div class="cmp-score-track"><i style="--bar:#0D9488;width:${secAvg !== null ? (secAvg / 5 * 100) : 0}%"></i></div>
            <b>${secAvg !== null ? formatNumber(secAvg) : '-'}</b>
          </div>
          <div class="cmp-score-row">
            <div><strong>Rata-rata Seluruh UMKM</strong><small>Semua sektor terdaftar</small></div>
            <div class="cmp-score-track"><i style="--bar:#0F172A;width:${natAvg !== null ? (natAvg / 5 * 100) : 0}%"></i></div>
            <b>${natAvg !== null ? formatNumber(natAvg) : '-'}</b>
          </div>
        </div>
        <div class="cmp-summary-cards">
          <div class="cmp-summary-card"><span>Selisih dari Rerata</span><b>${diffFromAvg === null ? '-' : (diffFromAvg >= 0 ? '+' : '') + formatNumber(diffFromAvg)}</b><small>Poin terhadap rerata nasional</small></div>
          <div class="cmp-summary-card"><span>Posisi di Sektor</span><b>${secRank ? '#' + secRank : '-'}</b><small>Dari ${sectorRows.length} UMKM se-sektor</small></div>
          <div class="cmp-summary-card"><span>UMKM Teratas</span><b style="font-size:15px">${escapeHtml(topRow?.nama || '-')}</b><small>Skor tertinggi saat ini</small></div>
          <div class="cmp-summary-card"><span>Skor Tertinggi</span><b>${topRow?.scoreOn5 != null ? formatNumber(topRow.scoreOn5) : '-'}</b><small>Batas atas periode ini</small></div>
        </div>
      </div>

      <div class="cmp-benchmark-panel">
        <div class="cmp-bench-head">
          <div><h3>Wawasan Perbandingan</h3><p>Ringkasan posisi relatif usaha Anda.</p></div>
        </div>
        <ul class="cmp-insight-list">
          <li class="cmp-insight-item"><div class="cmp-insight-icon">1</div><div><b>Posisi Terhadap Benchmark</b><span>${diffFromAvg === null ? 'Lengkapi evaluasi pemilik dan pegawai untuk menghitung perbandingan posisi usaha.' : diffFromAvg >= 0 ? `Skor usaha Anda unggul ${formatNumber(diffFromAvg)} poin dibanding rata-rata seluruh UMKM.` : `Skor usaha Anda terpaut ${formatNumber(Math.abs(diffFromAvg))} poin di bawah rata-rata seluruh UMKM.`}</span></div></li>
          <li class="cmp-insight-item"><div class="cmp-insight-icon">2</div><div><b>Keunggulan Faktor</b><span>${topFactors ? `${topFactors.label} menjadi keunggulan utama (${formatNumber(topFactors.val)}/5).` : 'Belum ada data faktor tervalidasi.'}</span></div></li>
          <li class="cmp-insight-item"><div class="cmp-insight-icon">3</div><div><b>Fokus Peningkatan</b><span>${lowFactors ? `${lowFactors.label} (${formatNumber(lowFactors.val)}/5) menjadi prioritas terpenting untuk mengejar benchmark sektor.` : 'Menunggu hasil pengisian lengkap.'}</span></div></li>
        </ul>
      </div>
    </div>

    <div class="cmp-double-grid">
      <div class="cmp-benchmark-panel">
        <div class="cmp-bench-head"><div><h3>Peta Radar Perbandingan 6 Faktor</h3><p>UMKM Anda dibandingkan rata-rata sektor dan seluruh UMKM.</p></div></div>
        <div class="cmp-radar-wrap"><canvas id="cmpRadarChart"></canvas></div>
      </div>
      <div class="cmp-benchmark-panel">
        <div class="cmp-bench-head"><div><h3>Arah Tindak Lanjut</h3><p>Rekomendasi berbasis keunggulan dan faktor terendah Anda.</p></div></div>
        <div class="cmp-factor-cards">
          <div class="cmp-factor-card good">
            <h4>Pertahankan Kekuatan: ${escapeHtml(topFactors?.label || '-')}</h4>
            <p>${topFactors ? `Skor ${formatNumber(topFactors.val)}/5 menunjukkan fondasi yang baik. Dokumentasikan praktik ini agar konsisten dijalankan tim.` : 'Menunggu data evaluasi.'}</p>
          </div>
          <div class="cmp-factor-card warn">
            <h4>Perbaiki Prioritas: ${escapeHtml(lowFactors?.label || '-')}</h4>
            <p>${lowFactors ? escapeHtml((FACTOR_ACTION_PLANS[lowFactors.key]?.steps || [])[0] || '') : 'Menunggu data evaluasi.'}</p>
          </div>
        </div>
        <div style="margin-top:16px">
          <h4 style="margin:0 0 10px;font-size:14px;font-weight:800">Peringkat Perbandingan (5 Teratas)</h4>
          <div class="cmp-rank-list">
            ${scoredRows.slice(0, 5).map(r => `
              <div class="cmp-rank-row ${r.isCurrentUmkm ? 'mine' : ''}">
                <div><strong>#${r.rank} ${escapeHtml(r.nama)}</strong>${r.isCurrentUmkm ? '<span class="cmp-tag-mine">Anda</span>' : ''}<div style="font-size:11.5px;color:var(--nusa-muted)">${escapeHtml(r.sektor)} &middot; ${escapeHtml(r.lokasi)}</div></div>
                <strong class="mono">${formatNumber(r.scoreOn5)} / 5</strong>
              </div>`).join('') || '<div class="umkm-empty-state">Belum ada UMKM dengan skor lengkap pada periode ini.</div>'}
          </div>
        </div>
      </div>
    </div>
    <div class="page-footer"><div>&copy; 2026 NusaMetrics. All rights reserved.</div><div class="footer-links"><a class="footer-link" href="#page-help" onclick="event.preventDefault();navigate('help')">Pusat Bantuan</a><a class="footer-link" href="#privacy" onclick="event.preventDefault();showModal('privacyModal')">Kebijakan Privasi</a></div></div>`;

  const radarCanvas = document.getElementById('cmpRadarChart');
  if (radarCanvas && typeof Chart !== 'undefined') {
    const existing = Chart.getChart(radarCanvas);
    if (existing) existing.destroy();
    new Chart(radarCanvas, {
      type: 'radar',
      data: {
        labels: FACTORS.map(f => f.key.toUpperCase()),
        datasets: [
          {
            label: mine?.nama || 'UMKM Anda',
            data: FACTORS.map(f => mine?.factors?.[f.key] ?? 0),
            borderColor: getActiveAccountTheme()?.color || '#2563EB',
            backgroundColor: getActiveAccountTheme() ? `rgba(${getActiveAccountTheme().rgb}, 0.16)` : 'rgba(37,99,235,0.16)',
            pointBackgroundColor: getActiveAccountTheme()?.color || '#2563EB',
            borderWidth: 2,
          },
          {
            label: 'Rata-rata Sektor',
            data: FACTORS.map(f => secAvgFactors(f.key)),
            borderColor: '#0D9488',
            backgroundColor: 'rgba(13,148,136,0.08)',
            borderDash: [5, 5],
            borderWidth: 2,
          },
          {
            label: 'Rata-rata Seluruh UMKM',
            data: FACTORS.map(f => avgFactors(f.key)),
            borderColor: '#64748B',
            backgroundColor: 'transparent',
            borderDash: [2, 4],
            borderWidth: 1.5,
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        scales: { r: { min: 0, max: 5, ticks: { stepSize: 1 } } },
        plugins: { legend: { position: 'bottom' } }
      }
    });
  }
}

function toggleSkorSort() {
  AppState.umkmSortDir = AppState.umkmSortDir === 'desc' ? 'asc' : 'desc';
  const icon = document.getElementById('skorSortIcon');
  if (icon) icon.innerHTML = AppState.umkmSortDir === 'desc' ? '&darr;' : '&uarr;';
  AppState.currentPage = 1;
  renderUmkmRecPage();
}

function exportUmkmCsv() {
  const rows = AppState.filteredData || [];
  if (!rows.length) {
    showToast('Tidak ada data untuk diekspor.', 'error');
    return;
  }
  const headers = ['Peringkat', 'ID UMKM', 'Nama UMKM', 'Lokasi', 'Sektor', 'Responden', 'Skor Kesehatan', 'Kategori', 'Faktor Terendah'];
  const csvRows = rows.map((u, idx) => [
    u.rank ?? (idx + 1),
    u.id,
    u.nama,
    u.lokasi,
    u.sektor,
    u.respondentCount,
    u.scoreOn5 !== null ? formatNumber(u.scoreOn5) : '-',
    u.category,
    u.lowestFactorName || '-'
  ]);
  downloadCsv('nusacare-umkm-leaderboard.csv', headers, csvRows);
  showToast('Data UMKM diekspor ke CSV.', 'success');
}

function renderUmkmInsights(sourceData) {
  const scored = sourceData.filter(r => r.scoreOn5 !== null);
  const totalEl = document.getElementById('insight-total');
  const avgEl = document.getElementById('insight-average');
  const excEl = document.getElementById('insight-excellent');
  const attEl = document.getElementById('insight-attention');

  if (totalEl) totalEl.textContent = String(sourceData.length);
  const avg = scored.length ? scored.reduce((s, r) => s + r.scoreOn5, 0) / scored.length : null;
  if (avgEl) avgEl.innerHTML = (avg === null ? '0' : formatNumber(avg)) + '<span>/5</span>';
  if (excEl) excEl.textContent = String(scored.filter(r => r.scoreOn5 >= 4.0).length);
  if (attEl) attEl.textContent = String(scored.filter(r => r.scoreOn5 < 3.5).length);

  // Top 5 Bar Chart
  const chartBox = document.getElementById('umkm-score-chart');
  if (chartBox) {
    const top5 = [...scored].sort((a, b) => b.scoreOn5 - a.scoreOn5).slice(0, 5);
    if (!top5.length) {
      chartBox.innerHTML = '<div class="umkm-empty-state">Belum ada skor evaluasi yang selesai pada filter ini.</div>';
    } else {
      chartBox.innerHTML = top5.map(u => {
        const pct = Math.max(4, Math.min(100, (u.scoreOn5 / 5) * 100));
        return `
          <div class="umkm-bar-row">
            <span class="umkm-bar-name" title="${escapeHtml(u.nama)}">${escapeHtml(u.nama)}</span>
            <div class="umkm-bar-track"><div class="umkm-bar-fill ${u.scoreOn5 < 3.5 ? 'is-low' : ''}" style="width:${pct.toFixed(1)}%"></div></div>
            <span class="umkm-bar-score">${formatNumber(u.scoreOn5)}</span>
          </div>`;
      }).join('');
    }
  }

  // Top 3 Lowest Priority Recommendations
  const prioBox = document.getElementById('umkm-priority-list');
  if (prioBox) {
    const lowest3 = [...scored].sort((a, b) => a.scoreOn5 - b.scoreOn5).slice(0, 3);
    if (!lowest3.length) {
      prioBox.innerHTML = '<div class="umkm-empty-state">Belum ada rekomendasi prioritas untuk ditampilkan.</div>';
    } else {
      prioBox.innerHTML = lowest3.map((u, idx) => {
        const rec = getFactorRecommendation(u);
        return `
          <div class="umkm-priority-card">
            <div class="umkm-priority-head">
              <span class="umkm-priority-rank">${idx + 1}</span>
              <div>
                <div class="umkm-priority-name">${escapeHtml(u.nama)}</div>
                <div class="umkm-priority-meta">${escapeHtml(u.sektor)} &middot; Fokus: ${escapeHtml(rec.factorLabel)}</div>
              </div>
              <span class="umkm-priority-score">${formatNumber(u.scoreOn5)} / 5</span>
            </div>
            <details class="umkm-rec-plan">
              <summary>Lihat langkah perbaikan</summary>
              <ol>${rec.steps.map(s => `<li>${escapeHtml(s)}</li>`).join('')}</ol>
              <div class="umkm-rec-indicator">Indikator perbaikan: ${escapeHtml(rec.indicator)}</div>
            </details>
          </div>`;
      }).join('');
    }
  }
}

async function renderUmkmRecPage() {
  const all = AppState.leaderboardRows || [];
  const q = (AppState.search || '').toLowerCase();
  const sector = AppState.activeFilter || 'semua';

  let filtered = all.filter(u => sector === 'semua' || (u.sektor || '').toLowerCase() === sector.toLowerCase());
  if (q) {
    filtered = filtered.filter(u =>
      [u.nama, u.lokasi, u.sektor, u.id, u.lowestFactorName].some(v => String(v || '').toLowerCase().includes(q))
    );
  }
  filtered.sort((a, b) => {
    const av = a.scoreOn5 ?? -1;
    const bv = b.scoreOn5 ?? -1;
    return AppState.umkmSortDir === 'asc' ? av - bv : bv - av;
  });

  AppState.umkmData = all;
  AppState.filteredData = filtered;
  AppState.listStatus = AppState.leaderboardStatus === 'ready' ? 'ready' : AppState.leaderboardStatus;

  renderUmkmInsights(filtered);

  const countLbl = document.getElementById('rec-count-label');
  if (countLbl) countLbl.textContent = `Menampilkan ${filtered.length} UMKM pada periode evaluasi terbaru.`;

  const totalPages = Math.max(1, Math.ceil(filtered.length / AppState.pageSize));
  AppState.currentPage = Math.min(AppState.currentPage, totalPages);
  const start = (AppState.currentPage - 1) * AppState.pageSize;
  const slice = filtered.slice(start, start + AppState.pageSize);

  const tbody = document.getElementById('umkmTableBody');
  if (tbody) {
    if (!slice.length) {
      tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;padding:28px;color:var(--nusa-muted)">Tidak ada data UMKM yang cocok dengan filter atau pencarian.</td></tr>';
    } else {
      tbody.innerHTML = slice.map((u, idx) => {
        const rec = getFactorRecommendation(u);
        const rankDisplay = u.rank ?? (start + idx + 1);
        const catColor = u.scoreOn5 === null ? '#64748B' : scoreColor(u.scoreOn5);
        return `
          <tr>
            <td class="mono" style="font-weight:700">#${rankDisplay}</td>
            <td class="umkm-name">${escapeHtml(u.nama)}${u.isCurrentUmkm ? ' <span class="cmp-tag-mine">Anda</span>' : ''}</td>
            <td>${escapeHtml(u.lokasi)}</td>
            <td>${escapeHtml(u.sektor)}</td>
            <td>${u.respondentCount}</td>
            <td><strong style="color:${catColor}">${u.scoreOn5 !== null ? formatNumber(u.scoreOn5) + ' / 5' : 'Belum lengkap'}</strong></td>
            <td>${u.scoreOn5 !== null ? escapeHtml(rec.factorLabel) : '-'}</td>
            <td>${u.scoreOn5 !== null ? escapeHtml(rec.headline) : 'Menunggu pengisian Pemilik & Pegawai'}</td>
          </tr>`;
      }).join('');
    }
  }
  safeSet('paginationInfo', `Halaman ${AppState.currentPage} dari ${totalPages} (${filtered.length} UMKM)`);
  renderPaginationBtns(AppState.currentPage, totalPages);
}

function generateUmkmPdfReport() {
  const data = AppState.myUmkmData;
  if (!data?.umkm) {
    showToast('Data UMKM belum dimuat.', 'error');
    return;
  }
  const u = data.umkm;
  const latest = data.latest_result;
  const factors = data.factor_scores || {};
  const members = data.members || [];
  const win = window.open('', '_blank', 'width=900,height=700');
  if (!win) {
    showToast('Izinkan pop-up browser untuk mencetak laporan PDF.', 'error');
    return;
  }
  const factorList = FACTORS.map(f => {
    const val = numberOrNull(factors[f.key.toUpperCase()]?.factor_score);
    return `<tr><td style="padding:8px;border:1px solid #E2E8F0">${escapeHtml(f.label)}</td><td style="padding:8px;border:1px solid #E2E8F0;font-weight:700">${val !== null ? formatNumber(val) + ' / 5.0' : '-'}</td></tr>`;
  }).join('');

  win.document.write(`<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8"><title>Laporan Kesehatan Usaha - ${escapeHtml(u.umkm_name)}</title>
  <style>body{font-family:sans-serif;color:#0F172A;padding:32px;line-height:1.6}h1{margin:0 0 6px}table{width:100%;border-collapse:collapse;margin:14px 0}th{background:#F8FAFC;text-align:left;padding:8px;border:1px solid #E2E8F0}</style></head>
  <body>
    <h1>Laporan Kesehatan Organisasi UMKM</h1>
    <p><strong>${escapeHtml(u.umkm_name)}</strong> (${escapeHtml(u.id_umkm || '-')}) &middot; Sektor: ${escapeHtml(u.sektor || '-')} &middot; Lokasi: ${escapeHtml(u.lokasi || '-')}</p>
    <p>Periode Aktif: <strong>${escapeHtml(data.current_period?.period_name || '-')}</strong> | Skor Gabungan: <strong>${latest?.score_on_5 != null ? formatNumber(latest.score_on_5) + ' / 5.0' : 'Belum tersedia'}</strong> (${escapeHtml(latest?.health_category || '-')})</p>
    <h2>Skor 6 Faktor</h2>
    <table><thead><tr><th>Faktor</th><th>Skor</th></tr></thead><tbody>${factorList}</tbody></table>
    <h2>Status Anggota (${members.length})</h2>
    <table><thead><tr><th>Email</th><th>Peran</th><th>Status Periode</th></tr></thead><tbody>${members.map(m => `<tr><td style="padding:8px;border:1px solid #E2E8F0">${escapeHtml(m.email)}</td><td style="padding:8px;border:1px solid #E2E8F0">${m.role === 'owner' ? 'Pemilik' : 'Pegawai'}</td><td style="padding:8px;border:1px solid #E2E8F0">${m.has_submitted ? 'Sudah mengisi' : 'Belum mengisi'}</td></tr>`).join('')}</tbody></table>
    <script>window.onload=function(){window.print();};</script>
  </body></html>`);
  win.document.close();
}

async function createNewEvaluationPeriod() {
  const nameInp = document.getElementById('newPeriodName');
  const minInp = document.getElementById('newPeriodMinEmp');
  const periodName = nameInp?.value.trim() || '';
  const minEmp = parseInt(minInp?.value || '1', 10) || 1;
  try {
    const res = await DashboardAPI.createPeriod({ period_name: periodName, min_employee_responses: minEmp });
    if (!res.ok) {
      showToast(res.message || 'Gagal membuat periode baru.', 'error');
      return;
    }
    showToast('Periode evaluasi baru berhasil dibuka.', 'success');
    await loadUmkmSummaryPage();
  } catch {
    showToast('Gagal menghubungi server.', 'error');
  }
}

async function closeEvaluationPeriod(periodId) {
  try {
    const res = await DashboardAPI.closePeriod(periodId);
    if (!res.ok) {
      showToast(res.message || 'Gagal menutup periode.', 'error');
      return;
    }
    showToast('Periode evaluasi berhasil dikunci.', 'success');
    await loadUmkmSummaryPage();
  } catch {
    showToast('Gagal menghubungi server.', 'error');
  }
}

function initHelpPage() {
  const root = document.getElementById('page-help');
  if (!root) return;
  let cat = 'all';
  const items = () => root.querySelectorAll('#hpList .hp-faq');
  const show = function() {
    const q = (root.querySelector('#hpSearch')?.value || '').trim().toLowerCase();
    let shown = 0;
    items().forEach(function(d) {
      const okCat = cat === 'all' || d.dataset.cat === cat;
      const okQ = !q || d.textContent.toLowerCase().indexOf(q) > -1;
      d.style.display = (okCat && okQ) ? '' : 'none';
      if (okCat && okQ) shown++;
      if (q && okCat && okQ && shown === 1) d.open = true;
      else if (!q) d.open = false;
    });
    const empty = root.querySelector('#hpEmpty');
    if (empty) empty.style.display = shown ? 'none' : 'block';
    const names = { all: 'semua topik', mulai: 'Memulai', skor: 'Membaca Skor', statistik: 'Statistik & Grafik' };
    const sub = root.querySelector('#hpSub');
    if (sub) sub.textContent = (q ? 'Hasil untuk "' + q + '" di ' : 'Menampilkan ') + names[cat];
  };
  window.helpFilter = show;
  window.helpCat = function(c) {
    cat = c;
    root.querySelectorAll('#hpCats .hp-cat').forEach(function(b) { b.classList.toggle('on', b.dataset.cat === c); });
    show();
  };
  window.helpQuick = function(t) {
    cat = 'all';
    root.querySelectorAll('#hpCats .hp-cat').forEach(function(b) { b.classList.toggle('on', b.dataset.cat === 'all'); });
    const search = root.querySelector('#hpSearch');
    if (search) search.value = t;
    show();
    const faq = root.querySelector('#hpFaq');
    if (faq) faq.scrollIntoView({ behavior: 'smooth' });
  };
  ['all', 'mulai', 'skor', 'statistik'].forEach(function(c) {
    const n = c === 'all' ? items().length : root.querySelectorAll('#hpList .hp-faq[data-cat="' + c + '"]').length;
    const el = root.querySelector('#hpCnt-' + c);
    if (el) el.textContent = n + ' artikel';
  });
  AppState.helpInited = true;
}

async function loadUmkmSummaryPage() {
  const box = document.getElementById('umkm-summary-content');
  if (!box) return;
  box.setAttribute('aria-busy', 'true');
  box.innerHTML = '<div class="summary-loading-state" role="status"><span class="summary-loading-spinner" aria-hidden="true"></span><span><strong>Menyiapkan ringkasan evaluasi</strong><small>Mengambil profil UMKM, anggota, periode, dan hasil terbaru...</small></span></div>';

  try {
    const isOwner = String(AppState.currentUser?.role || '').toLowerCase() === 'owner';
    const [umkmRes, histRes, invRes] = await Promise.all([
      DashboardAPI.getMyUmkm(),
      DashboardAPI.getPeriodHistory(),
      isOwner ? InviteAPI.list() : Promise.resolve(null),
    ]);

    if (!umkmRes.ok || !umkmRes.data) throw new Error(umkmRes.message || 'Gagal memuat ringkasan UMKM.');
    const data = umkmRes.data;
    AppState.myUmkmData = data;
    const history = (histRes?.ok && Array.isArray(histRes.data)) ? histRes.data : [];
    const invites = (invRes?.ok && Array.isArray(invRes.data?.rows)) ? invRes.data.rows : [];

    const umkm = data.umkm || {};
    const officialResult = data.latest_result || null;
    const ownerSub = (data.owner_submission && Number(data.owner_submission.validation_pass) === 1) ? data.owner_submission : null;
    const latest = officialResult || ownerSub || getResolvedAccountHealth();
    const isPreliminary = !officialResult && Boolean(latest);
    const fScores = data.factor_scores || {};
    const members = data.members || [];
    const period = data.current_period || null;
    const comp = data.completion || {};

    const empCount = members.filter(m => m.role === 'employee').length;
    const score = numberOrNull(latest?.score_on_5);
    const summaryTheme = applyCategoryTheme();

    const factorRows = FACTORS.map(f => {
      const val = numberOrNull(fScores[f.key.toUpperCase()]?.factor_score);
      const pct = val === null ? 0 : Math.max(0, Math.min(100, (val / 5) * 100));
      return `
        <div class="summary-factor-row">
          <span class="summary-factor-name">${escapeHtml(f.label)}</span>
          <span class="summary-factor-bar"><i style="width:${pct.toFixed(1)}%;background:${val === null ? '#CBD5E1' : scoreColor(val)}"></i></span>
          <span class="summary-factor-score">${val === null ? '-' : formatNumber(val)}</span>
        </div>`;
    }).join('');

    box.setAttribute('aria-busy', 'false');
    box.innerHTML = `
      <div class="umkm-hero" style="margin-bottom:20px">
        <div class="umkm-hero-copy">
          <span class="umkm-eyebrow">${escapeHtml(umkm.id_umkm || 'UMKM SAYA')} &middot; ${escapeHtml(umkm.sektor || '-')} &middot; ${escapeHtml(umkm.lokasi || '-')}</span>
          <h1>${escapeHtml(umkm.umkm_name || 'UMKM Anda')}</h1>
          <p>Periode aktif: <strong>${escapeHtml(period?.period_name || 'Belum ada periode terbuka')}</strong> (${period?.status === 'open' ? 'Buka' : 'Ditutup'})</p>
        </div>
        <div class="umkm-hero-actions">
          <button type="button" class="btn-secondary" onclick="generateUmkmPdfReport()">Cetak / Simpan Laporan PDF</button>
          <button type="button" class="btn-primary" onclick="navigate('formdata')">Isi Evaluasi</button>
        </div>
      </div>

      <div class="summary-grid">
        <div class="summary-tile">
          <div class="summary-tile-label">${isPreliminary ? 'SKOR SEMENTARA' : 'SKOR GABUNGAN'}</div>
          <div class="summary-tile-value" style="color:${score === null ? 'var(--nusa-ink)' : (summaryTheme ? summaryTheme.color : scoreColor(score))}">${score === null ? '-' : formatNumber(score)} <small>/ 5</small></div>
          <div class="summary-tile-note">${latest?.health_category ? `<span class="summary-cat-badge ${summaryTheme ? 'theme-' + summaryTheme.key : ''}">${escapeHtml(latest.health_category)}</span>${isPreliminary ? '<div style="margin-top:4px;font-size:10px;color:var(--nusa-muted)">Menunggu peran lain untuk skor gabungan</div>' : ''}` : 'Menunggu pengisian Pemilik & Pegawai'}</div>
        </div>
        <div class="summary-tile">
          <div class="summary-tile-label">JUMLAH KARYAWAN AKTIF</div>
          <div class="summary-tile-value">${empCount}</div>
          <div class="summary-tile-note">Total anggota: ${members.length} akun</div>
        </div>
        <div class="summary-tile">
          <div class="summary-tile-label">KELENGKAPAN PENGISIAN</div>
          <div class="summary-tile-value">${comp.submitted_accounts || 0} / ${comp.active_accounts || members.length}</div>
          <div class="summary-tile-note">Syarat pegawai: min. ${comp.required_employee_responses || 1} respons</div>
        </div>
      </div>

      <div class="summary-card">
        <h3>Skor 6 Faktor Organisasi</h3>
        <p>Gabungan penilaian Pemilik (Sumber Daya, Inovasi/Operasional, Eksternal) dan Pegawai (Kepemimpinan, Proses, Budaya).</p>
        <div class="summary-factor-list">${factorRows}</div>
      </div>

      <div class="summary-card">
        <h3>Status Pengisian Anggota</h3>
        <p>Pantau akun Pemilik dan Pegawai yang sudah mengisi pada periode ${escapeHtml(period?.period_name || 'aktif')}.</p>
        ${members.length ? `
          <div class="summary-members">
            ${members.map(m => `
              <div class="summary-member">
                <div class="summary-member-avatar">${escapeHtml((m.email || '?').charAt(0).toUpperCase())}</div>
                <div class="summary-member-copy">
                  <strong>${escapeHtml(m.email)}</strong>
                  <small>${m.role === 'owner' ? 'Pemilik usaha' : 'Pegawai'} &middot; ${m.has_submitted ? 'Sudah mengisi periode ini' : 'Belum mengisi periode ini'}</small>
                </div>
                <span class="summary-member-tag ${m.has_submitted ? 'employee' : ''}">${m.has_submitted ? 'Selesai' : 'Menunggu'}</span>
              </div>`).join('')}
          </div>` : '<div class="summary-empty">Belum ada anggota terdaftar.</div>'}
      </div>

      <div class="summary-card">
        <h3>Riwayat &amp; Manajemen Periode Evaluasi</h3>
        <p>Buka periode baru untuk mengulang evaluasi berkala atau kunci periode yang sudah selesai.</p>
        ${isOwner ? `
          <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end;padding:14px;background:var(--nusa-surface-low);border:1px solid var(--nusa-border);border-radius:12px;margin-bottom:14px">
            <div style="flex:1;min-width:180px">
              <label for="newPeriodName" style="display:block;font-size:12px;font-weight:700;margin-bottom:4px">Nama Periode Baru (opsional)</label>
              <input id="newPeriodName" type="text" placeholder="Contoh: Evaluasi Triwulan 2" style="width:100%;height:38px;padding:0 10px;border:1px solid var(--nusa-border);border-radius:8px;background:#fff">
            </div>
            <div style="width:160px">
              <label for="newPeriodMinEmp" style="display:block;font-size:12px;font-weight:700;margin-bottom:4px">Min. Respons Pegawai</label>
              <input id="newPeriodMinEmp" type="number" min="1" max="50" value="1" style="width:100%;height:38px;padding:0 10px;border:1px solid var(--nusa-border);border-radius:8px;background:#fff">
            </div>
            <button type="button" class="btn-primary" style="height:38px" onclick="createNewEvaluationPeriod()">Buat Periode Baru</button>
          </div>` : ''}
        <div style="display:grid;gap:10px">
          ${history.length ? history.map(h => `
            <div class="period-row">
              <div>
                <strong>${escapeHtml(h.period_name)}</strong>
                <div style="font-size:12px;color:var(--nusa-muted)">Mulai: ${formatTanggal(h.started_at)} &middot; Responden: ${Number(h.respondent_count || 0)}</div>
              </div>
              <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
                <span style="font-weight:800;color:${h.score_on_5 != null ? scoreColor(Number(h.score_on_5)) : 'var(--nusa-muted)'}">${h.score_on_5 != null ? formatNumber(h.score_on_5) + ' / 5' : 'Belum lengkap'}</span>
                <span style="padding:3px 10px;border-radius:999px;font-size:11px;font-weight:700;${h.period_status === 'open' ? 'background:var(--nusa-accent-soft);color:var(--nusa-accent-deep)' : 'background:#F1F5F9;color:#475569'}">${h.period_status === 'open' ? 'Terbuka' : 'Terkunci'}</span>
                ${isOwner && h.period_status === 'open' ? `<button type="button" class="btn-secondary" style="padding:5px 10px;font-size:11.5px" onclick="closeEvaluationPeriod(${Number(h.period_id)})">Kunci Periode</button>` : ''}
              </div>
            </div>`).join('') : '<div class="summary-empty">Belum ada periode evaluasi.</div>'}
        </div>
      </div>

      ${isOwner ? `
        <div class="summary-card">
          <h3>Manajemen Undangan Pegawai</h3>
          <p>Buat undangan personal untuk satu pegawai. Setiap kode terikat pada satu alamat email dan hanya dapat digunakan satu kali.</p>
          <div style="margin-bottom:14px">${inviteGeneratorHTML('summary')}</div>
          <div id="summary-invite-history" style="display:grid;gap:8px">
            ${invites.length ? invites.map(inv => `
              <div class="invite-row">
                <div>
                  <strong class="mono">${escapeHtml(inv.invite_code)}</strong>
                  <div style="font-size:12px;color:var(--nusa-muted)">Email: ${escapeHtml(inv.invited_email || inv.used_by_email || 'Semua email')} &middot; Berlaku s/d ${formatTanggal(inv.expires_at)}</div>
                </div>
                <div style="display:flex;align-items:center;gap:8px">
                  <span style="padding:3px 10px;border-radius:999px;font-size:11px;font-weight:700;background:var(--nusa-accent-soft);color:var(--nusa-accent-deep)">${escapeHtml(inv.status)}</span>
                  ${inv.status === 'aktif' ? `
                    <button type="button" class="btn-secondary" style="padding:4px 10px;font-size:11.5px" onclick="copyText('${escapeHtml(inv.invite_code)}')">Salin</button>
                    <button type="button" class="btn-secondary" style="padding:4px 10px;font-size:11.5px;color:#DC2626;border-color:#FECACA" onclick="revokeInviteCode(${Number(inv.id)})">Cabut</button>
                  ` : ''}
                </div>
              </div>`).join('') : '<div class="summary-empty">Belum ada undangan pegawai dibuat.</div>'}
          </div>
        </div>` : ''}
    `;
    if (isOwner) initInviteGenerator('summary', 'summary-invite-history');
  } catch (err) {
    box.setAttribute('aria-busy', 'false');
    box.innerHTML = `<div class="summary-empty">${escapeHtml(err.message)}</div>`;
  }
}

function initDashboard() {
  const token = tokenNow();
  if (initPromise && dashboardToken === token) return initPromise;
  dashboardEpoch++;
  dashboardToken = token;
  requests = {};
  notificationVersion++;
  mockDataLoaded = false;
  currentUserUMKM = null;
  Object.keys(CHARTS).forEach(destroyChart);
  AppState.chartsInit = {};
  AppState.currentUser = null;
  AppState.sessionUserId = null;
  AppState.umkmData = [];
  AppState.filteredData = [];
  AppState.leaderboardRows = [];
  AppState.leaderboardMeta = null;
  AppState.leaderboardStatus = 'idle';
  AppState.umkmSortDir = 'desc';
  AppState.myUmkmData = null;
  AppState.lastSubmittedHealth = null;
  AppState.periodHistoryRows = [];
  AppState.dashboardStats = null;
  AppState.factorAverages = null;
  AppState.categoryCounts = [];
  AppState.factorStddev = null;
  AppState.activeFilter = 'semua';
  AppState.search = '';
  AppState.currentPage = 1;
  AppState.page = 'home';
  AppState.listStatus = 'loading';
  AppState.statsStatus = 'loading';
  AppState.profileStatus = 'idle';
  AppState.listError = AppState.statsError = AppState.profileError = '';
  AppState.notifications = { rows: [], unread: null, status: 'idle', cursor: null, error: '', marking: false };
  AppState.mySummary = null;
  AppState.mySummaryStatus = 'idle';
  AppState.mySummaryError = '';
  AppState.myScoped = false;
  resetCategoryTheme();
  const search = document.getElementById('searchInput');
  if (search) search.value = '';
  try {
    const size = Number(localStorage.getItem('nexa_page_size'));
    AppState.pageSize = [6, 12, 24].includes(size) ? size : 6;
  } catch { AppState.pageSize = 6; }
  if (window.innerWidth <= 900) closeSidebar();
  updateUserDisplay();
  renderProfilePage();
  renderNotifications();
  applyDynamicData();

  const ctx = requestContext();
  const profile = loadProfile();
  const notifications = loadNotifications();
  const promise = (async () => {
    const profileOk = await profile;
    if (!isCurrent(ctx)) return;
    if (profileOk) {
      await Promise.all([loadDashboardData(), loadUmkmData(), notifications, loadMySummary(true), loadLeaderboardData(true)]);
    } else {
      await notifications;
    }
    if (isCurrent(ctx)) {
      if (AppState.mySummary?.umkm) syncCurrentUserUMKM();
      applyCategoryTheme();
      applyDynamicData();
      renderHomeSummary();
      if (AppState.page === 'home' && !AppState.chartsInit.home) initHomeCharts();
    }
  })().catch(error => {
    if (isCurrent(ctx)) {
      AppState.statsStatus = 'error';
      AppState.statsError = `Dashboard gagal dimuat: ${error.message}`;
      renderDataStatus();
    }
  });
  initPromise = promise;
  promise.finally(() => { if (initPromise === promise) initPromise = null; }).catch(() => {});
  return promise;
}
