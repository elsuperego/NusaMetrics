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
let requests = {};
let notificationVersion = 0;
let navigationVersion = 0;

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
  AppState.sidebarOpen = !AppState.sidebarOpen;
  document.getElementById('sidebar')?.classList.toggle('collapsed', !AppState.sidebarOpen);
  document.getElementById('topbar')?.classList.toggle('sidebar-closed', !AppState.sidebarOpen);
  document.getElementById('main')?.classList.toggle('sidebar-closed', !AppState.sidebarOpen);
  document.getElementById('sidebarOverlay')?.classList.toggle('show', AppState.sidebarOpen && window.innerWidth <= 900);
}
function closeSidebar() {
  AppState.sidebarOpen = false;
  document.getElementById('sidebar')?.classList.add('collapsed');
  document.getElementById('topbar')?.classList.add('sidebar-closed');
  document.getElementById('main')?.classList.add('sidebar-closed');
  document.getElementById('sidebarOverlay')?.classList.remove('show');
}
function navigate(page) {
  const target = document.getElementById('page-' + page);
  if (!target) return;
  document.querySelectorAll('.dropdown-menu').forEach(d => d.classList.remove('show'));
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.toggle('active', n.dataset.page === page));
  target.classList.add('active');
  AppState.page = page;
  const navigation = ++navigationVersion;
  window.scrollTo(0, 0);
  if (window.innerWidth <= 900) closeSidebar();
  if (page === 'formdata') openAssessmentForm(navigation);
  if (page === 'profile') loadProfile();
  if (page === 'notifications') loadNotifications();
  if (page === 'settings') {
    const select = document.getElementById('settingsPageSize');
    if (select) select.value = String(AppState.pageSize);
  }
  if (['home', 'factor', 'distribution', 'comparison', 'umkmrec'].includes(page)) {
    if (!initPromise) {
      if (AppState.statsStatus === 'idle' || AppState.statsStatus === 'error') loadDashboardData();
      if (AppState.listStatus === 'idle' || AppState.listStatus === 'error') loadUmkmData();
    }
    applyDynamicData();
    renderActiveCharts();
  }
}
async function openAssessmentForm(navigation) {
  if (typeof resetAndBuildForm !== 'function') return;
  const ctx = requestContext();
  const button = document.getElementById('btnSaveEval');
  try {
    if (AppState.profileStatus !== 'ready') {
      safeSet('formMainContent', 'Memuat profil akun sebelum membuka formulir...');
      safeSet('calcRows', '');
      safeSet('health-cat', '-');
      safeSet('health-sub', '');
      if (button) button.disabled = true;
      await loadProfile();
    }
    if (!isCurrent(ctx) || navigation !== navigationVersion || AppState.page !== 'formdata') return;
    if (AppState.profileStatus !== 'ready') {
      safeSet('formMainContent', 'Formulir belum dapat dibuka karena profil gagal dimuat. Buka kembali halaman untuk mencoba lagi.');
      return;
    }
    resetAndBuildForm();
    if (button) button.disabled = false;
  } catch (error) {
    if (isCurrent(ctx) && navigation === navigationVersion) {
      safeSet('formMainContent', `Formulir gagal dibuka: ${error.message}`);
      if (button) button.disabled = true;
    }
  }
}
function saveDashboardSettings() {
  const pageSize = Number(document.getElementById('settingsPageSize')?.value);
  if (![6, 12, 24].includes(pageSize)) return;
  try { localStorage.setItem('nexa_page_size', String(pageSize)); } catch {
    showToast('Pengaturan tidak dapat disimpan. Periksa izin penyimpanan browser.', 'error');
    return;
  }
  AppState.pageSize = pageSize;
  AppState.currentPage = 1;
  renderUmkmTable();
  showToast('Pengaturan tersimpan di browser ini.', 'success');
}

function updateUserDisplay() {
  const user = AppState.profileStatus === 'ready' ? AppState.currentUser : null;
  const displayName = user?.umkm_name || user?.email?.split('@')[0] || 'Pengguna';
  if (user) user.displayName = displayName;
  ['topbarAvatar', 'notifAvatar', 'helpAvatar'].forEach(id => safeSet(id, user ? displayName.charAt(0).toUpperCase() : '?'));
  safeSet('topbarName', user ? displayName : '-');
  safeSet('topbarRole', user ? (user.role === 'employee' ? 'Pegawai' : 'Owner') : '-');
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
    'SANGAT BAIK': 'Pertahankan Kinerja',
    'BAIK': 'Optimalisasi Proses',
    'CUKUP': 'Peningkatan SDM',
    'BURUK': 'Intervensi Segera',
    'PERLU PERHATIAN': 'Intervensi Segera',
  };
  return rules[category] ? `Berbasis aturan kategori: ${rules[category]}` : 'Aturan rekomendasi belum tersedia untuk kategori ini';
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
  rebuildCategoryMenus();
  applyDynamicData();
  return trackRequest('list', ctx, async () => {
    try {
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
      AppState.currentPage = 1;
      refilterData();
      rebuildCategoryMenus();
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
        applyDynamicData();
        renderActiveCharts();
      }
    }
  });
}
function loadDashboardData() {
  const pending = pendingRequest('stats');
  if (pending) return pending;
  const ctx = requestContext();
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
  AppState.search = String(value).trim();
  AppState.currentPage = 1;
  refilterData();
  applyDynamicData();
  if (AppState.page !== 'umkmrec') navigate('umkmrec');
}
function filterByKategori(category) {
  AppState.activeFilter = category;
  AppState.currentPage = 1;
  refilterData();
  applyDynamicData();
  navigate('umkmrec');
}
function filterUmkmTable(sector) { filterByKategori(sector); }
function rebuildCategoryMenus() {
  const sectors = [...new Set(AppState.umkmData.map(u => u.sektor).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'id'));
  ['categoryDrop', 'filterDrop'].forEach(id => {
    const menu = document.getElementById(id);
    if (!menu) return;
    menu.replaceChildren();
    [['semua', 'Semua UMKM'], ...sectors.map(s => [s, s])].forEach(([value, label]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'dropdown-item';
      button.textContent = label;
      button.addEventListener('click', () => filterByKategori(value));
      menu.appendChild(button);
    });
  });
}
function formatOmzet(value) {
  if (value === null || value === undefined || value === '') return '-';
  try { return BigInt(value).toLocaleString('id-ID'); } catch { return String(value); }
}
function renderUmkmTable() {
  const data = AppState.filteredData;
  const ready = AppState.listStatus === 'ready';
  const totalPages = Math.max(1, Math.ceil(data.length / AppState.pageSize));
  AppState.currentPage = Math.min(AppState.currentPage, totalPages);
  const start = (AppState.currentPage - 1) * AppState.pageSize;
  const slice = data.slice(start, start + AppState.pageSize);
  const tbody = document.getElementById('umkmTableBody');
  if (tbody) {
    if (!ready || !slice.length) {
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
  safeSet('paginationInfo', ready ? `Halaman ${AppState.currentPage} dari ${totalPages} (${data.length} data sesuai filter)` : '-');
  safeSet('table-range', ready ? (data.length ? `${start + 1}-${start + slice.length}` : '0') : '-');
  safeSet('rec-total-count', ready ? data.length : '-');
  safeSet('stat-total-rec', ready ? data.length : '-');
  const scores = data.map(u => u.scoreOn5).filter(s => s !== null);
  const mean = scores.length ? scores.reduce((sum, score) => sum + score, 0) / scores.length : null;
  safeSet('stat-avg-rec', mean === null ? '-' : `${formatNumber(mean * 20)}/100`);
  const fill = document.querySelector('#page-umkmrec .progress-bar-fill');
  if (fill) fill.style.width = `${mean === null ? 0 : mean * 20}%`;
  renderPaginationBtns(AppState.currentPage, ready ? totalPages : 1);
  const sectors = sectorStats(data).filter(s => s.mean !== null).sort((a, b) => a.mean - b.mean);
  safeSet('critical-sector', ready && sectors.length ? `${sectors[0].name || 'Tanpa sektor'} (${formatNumber(sectors[0].mean)}/5, n=${sectors[0].scored})` : '-');
  const criticalLabel = document.querySelector('#critical-sector')?.previousElementSibling;
  if (criticalLabel) criticalLabel.textContent = 'SEKTOR DENGAN RERATA TERENDAH (FILTER)';
  const counts = new Map();
  data.forEach(u => counts.set(u.category, (counts.get(u.category) || 0) + 1));
  const lowCounts = FACTORS.map(f => ({ ...f, count: data.filter(u => u.lowestFactor === f.key).length })).filter(f => f.count);
  safeSet('recommendation-summary', !ready ? dataMessage(AppState.listStatus, 'Daftar penilaian') : !data.length ?
    'Tidak ada penilaian dalam filter ini.' :
    `Berdasarkan ${data.length} penilaian sesuai filter. Kategori tersimpan: ${[...counts].map(([category, count]) => `${category ?? 'Tanpa kategori'}: ${count}`).join('; ')}. ` +
    (lowCounts.length ? `Faktor terendah per penilaian (jika seri, urutan INS, LDI, WEQ, OV, OPS, ECT): ${lowCounts.map(f => `${f.label}: ${f.count}`).join('; ')}. ` : 'Skor faktor belum tersedia. ') +
    'Rekomendasi tabel adalah aturan berdasarkan kategori, bukan catatan intervensi.');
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
  renderUmkmTable();
}
function showUmkmDetail(id) {
  const u = AppState.umkmData.find(row => row.id === String(id));
  if (u) showToast(`${u.nama || 'Penilaian'} (ID ${u.id}): ${formatNumber(u.scoreOn5)}/5. Kategori: ${u.category ?? '-'}. ${u.faktor}. ${u.rek}`);
}

function aggregateFactors() {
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
  const total = ready ? numberOrNull(stats?.total_umkm) : null;
  updateTotalDisplay(total);
  const valid = numberOrNull(stats?.total_valid);
  const sehat = numberOrNull(stats?.sehat_count);
  safeSet('stat-sehat-pct', ready && valid > 0 && sehat !== null ? `${formatNumber(sehat / valid * 100, 1)}%` : '-');
  const healthLabel = document.querySelector('#stat-sehat-pct')?.previousElementSibling;
  if (healthLabel) healthLabel.textContent = 'Sehat (komposit ≥ 0,6)';
  safeSet('stat-best-score', ready ? formatNumber(stats?.best_score) : '-');
  safeSet('stat-worst-score', ready ? formatNumber(stats?.worst_score) : '-');
  updateDonutLegend();
  const factors = aggregateFactors();
  document.querySelectorAll('#page-factor .factor-card').forEach((card, i) => {
    const factor = factors[i];
    if (!factor) return;
    const score = card.querySelector('.factor-score');
    if (score) score.textContent = `${formatNumber(factor.value)} / 5`;
    const badge = card.querySelector('.factor-badge');
    if (badge) {
      const status = getFactorBadge(factor.value);
      badge.textContent = status.label;
      badge.className = `factor-badge ${status.className}`;
    }
    const sd = numberOrNull(AppState.factorStddev?.['stddev_' + factor.key]);
    const dev = card.querySelector('.factor-dev');
    if (dev) dev.textContent = sd === null ? 'SD populasi: belum tersedia' : `SD populasi: ${formatNumber(sd * 5)} (skala 0-5)`;
  });
  const ranked = factors.filter(f => f.value !== null).sort((a, b) => a.value - b.value);
  const summary = !ready ? dataMessage(AppState.statsStatus, 'agregat penilaian') : !ranked.length ?
    `Agregat global: ${total ?? '-'} penilaian tervalidasi. Skor faktor belum tersedia.` :
    `Agregat global dari ${total ?? '-'} penilaian tervalidasi, tidak mengikuti filter tabel. Rerata faktor tersedia (rendah ke tinggi): ${ranked.map(f => `${f.label} ${formatNumber(f.value)}/5`).join('; ')}. Peringkat relatif ini bukan ambang diagnosis.`;
  document.querySelectorAll('.ai-text, .exec-text').forEach(el => { el.textContent = summary; });
  const priorityLabel = document.querySelector('.priority-label');
  if (priorityLabel) priorityLabel.textContent = 'RERATA FAKTOR TERENDAH';
  const strengthLabel = document.querySelector('.strength-label');
  if (strengthLabel) strengthLabel.textContent = 'RERATA FAKTOR TERTINGGI';
  const priority = document.querySelector('.priority-text');
  if (priority) priority.textContent = ranked.length ? `${ranked[0].label}: ${formatNumber(ranked[0].value)}/5` : '-';
  const strength = document.querySelector('.strength-text');
  if (strength) strength.textContent = ranked.length ? `${ranked[ranked.length - 1].label}: ${formatNumber(ranked[ranked.length - 1].value)}/5` : '-';
  document.querySelectorAll('#page-comparison .factor-row').forEach((row, i) => {
    const value = factors[i]?.value ?? null;
    const score = row.querySelector('.factor-row-score');
    if (score) score.textContent = `${formatNumber(value)} / 5`;
    const fill = row.querySelector('.bar-fill');
    if (fill) fill.style.width = `${value === null ? 0 : value / 5 * 100}%`;
  });
  const scored = AppState.umkmData.filter(u => u.scoreOn5 !== null).sort((a, b) => a.scoreOn5 - b.scoreOn5);
  [['crit', scored[0]], ['top', scored[scored.length - 1]]].forEach(([key, u]) => {
    safeSet(`comp-${key}-id`, u ? `${u.nama || 'Penilaian'} (ID ${u.id})` : '-');
    safeSet(`comp-${key}-score`, u ? `${formatNumber(u.scoreOn5)} / 5` : '-');
    safeSet(`comp-${key}-status`, u ? u.category ?? 'Kategori belum tersedia' : '-');
    const status = document.getElementById(`comp-${key}-status`);
    if (status) status.className = 'performer-status';
  });
  const meanPct = ready ? numberOrNull(stats?.avg_score_pct) : null;
  safeSet('comp-gap-avg', meanPct === null ? '-' : `${formatNumber(meanPct / 20)} / 5`);
  const gapBar = document.getElementById('comp-gap-bar');
  if (gapBar) gapBar.style.width = `${meanPct ?? 0}%`;
  const best = ready ? numberOrNull(stats?.best_score) : null;
  const worst = ready ? numberOrNull(stats?.worst_score) : null;
  const disparity = best > 0 && worst !== null ? (best - worst) / best * 100 : best === 0 && worst === 0 ? 0 : null;
  safeSet('comp-gap-text', best !== null && worst !== null ? `Selisih skor agregat tertinggi dan terendah: ${formatNumber(best - worst)} pada skala 0-5. Disparitas relatif terhadap skor tertinggi: ${formatNumber(disparity, 1)}%. Agregat global tidak mengikuti filter tabel.` : dataMessage(AppState.statsStatus, 'agregat penilaian'));
  const latest = AppState.umkmData.map(u => u.submitted_at).filter(Boolean).sort().pop();
  safeSet('comparison-updated', AppState.listStatus === 'ready' ? (latest ? `Penilaian terbaru: ${latest} (waktu tersimpan)` : 'Belum ada penilaian tervalidasi') : dataMessage(AppState.listStatus, 'waktu penilaian'));
  const sectorContainer = document.getElementById('sector-distribution');
  if (sectorContainer) {
    sectorContainer.replaceChildren();
    if (AppState.listStatus !== 'ready' || !AppState.umkmData.length) sectorContainer.textContent = dataMessage(AppState.listStatus, 'distribusi sektor');
    else {
      const caption = document.createElement('p');
      caption.textContent = 'Seluruh daftar penilaian tervalidasi, tidak mengikuti filter tabel.';
      sectorContainer.appendChild(caption);
      sectorStats(AppState.umkmData).sort((a, b) => b.count - a.count).forEach(s => {
        const row = document.createElement('p');
        row.textContent = `${s.name || 'Tanpa sektor'}: ${s.count} penilaian; rerata ${formatNumber(s.mean)}/5 (${s.scored} skor tersedia).`;
        sectorContainer.appendChild(row);
      });
    }
  }
  renderUmkmTable();
  updateDistributionUI();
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
  safeSet('dist-populasi', ready ? `Filter: ${AppState.filteredData.length} penilaian, ${d.n} skor tersedia` : dataMessage(AppState.listStatus, 'distribusi skor'));
  safeSet('dist-mean', `μ: ${formatNumber(d.mean)}`);
  [['bw-median-score', d.q2], ['bw-q1', d.q1], ['bw-q2', d.q2], ['bw-q3', d.q3], ['bw-iqr', d.iqr]].forEach(([id, value]) => safeSet(id, formatNumber(value)));
  safeSet('outlier-count-title', `Data Outlier (${ready ? d.outliers.length : '-'})`);
  const tbody = document.getElementById('outlier-tbody');
  if (tbody) tbody.innerHTML = d.outliers.length ? d.outliers.map(u => `<tr><td>${escapeHtml(u.id)}</td><td class="z-score">${formatNumber(u.z)}</td></tr>`).join('') :
    `<tr><td colspan="2">${escapeHtml(!ready ? dataMessage(AppState.listStatus, 'distribusi skor') : !d.n ? 'Tidak ada skor tersedia dalam filter ini.' : 'Tidak ada outlier (|Z| > 2,5).')}</td></tr>`;
  safeSet('distribution-insight', !ready ? dataMessage(AppState.listStatus, 'distribusi skor') : !d.n ?
    'Tidak ada skor tersedia dalam filter ini. Ubah filter atau tambahkan penilaian.' :
    `${d.n} skor aktual sesuai filter tabel. Rerata ${formatNumber(d.mean)}, SD populasi ${formatNumber(d.sd)}, minimum ${formatNumber(d.min)}, maksimum ${formatNumber(d.max)} pada skala 0-5. Kotak Q1-Q3; garis rentang minimum-maksimum. Outlier dihitung dengan |Z| > 2,5.`);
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
  downloadCsv('SiSEHAT_Penilaian.csv', ['ID Submission', 'Nama UMKM', 'Lokasi', 'Sektor', 'Omzet', 'Skor /5', 'Kategori', ...FACTORS.map(f => f.key.toUpperCase() + ' (0-1)'), 'Faktor Terendah', 'Rekomendasi Berbasis Aturan', 'Waktu Tersimpan'],
    AppState.filteredData.map(u => [u.id, u.nama, u.lokasi, u.sektor, u.omzet, u.scoreOn5, u.category, ...FACTORS.map(f => u.factors[f.key]), u.faktor, u.rek, u.submitted_at]));
}
function exportOutliers() {
  if (AppState.listStatus !== 'ready') return showToast('Tunggu hingga daftar penilaian berhasil dimuat.', 'error');
  const d = distributionStats();
  if (!d.outliers.length) return showToast('Tidak ada outlier dalam filter ini untuk diekspor.');
  downloadCsv('SiSEHAT_Outlier.csv', ['ID Submission', 'Nama UMKM', 'Skor /5', 'Rerata Filter', 'SD Populasi', '|Z|'],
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
    container.textContent = AppState.profileStatus === 'error' ? AppState.profileError : 'Memuat profil terkini dari database...';
    return;
  }
  const user = AppState.currentUser;
  const displayName = user.displayName || user.umkm_name || user.email?.split('@')[0] || 'Pengguna';
  const role = user.role === 'employee' ? 'Pegawai' : 'Owner';
  container.innerHTML = `
    <div class="profile-hero card" style="display:flex;align-items:center;gap:24px;flex-wrap:wrap;margin-bottom:20px;overflow-wrap:anywhere">
      <div class="avatar" aria-hidden="true">${escapeHtml(displayName.charAt(0).toUpperCase())}</div>
      <div><h2>${escapeHtml(displayName)}</h2><p>${escapeHtml(user.email)}</p><span>${escapeHtml(role)}</span></div>
    </div>
    <div class="card" style="margin-bottom:20px"><h3>Informasi akun</h3>
      ${infoRow('', 'Nama UMKM', user.umkm_name ?? '-')}
      ${infoRow('', 'Email', user.email ?? '-')}
      ${infoRow('', 'Peran', role)}
      ${infoRow('', 'Lokasi', user.lokasi ?? '-')}
      ${infoRow('', 'Sektor', user.sektor ?? '-')}
      ${infoRow('', 'Omzet/Bulan', user.omzet === null ? '-' : 'IDR ' + formatOmzet(user.omzet))}
    </div>
    <div class="card"><h3>Aksi cepat</h3><div class="profile-actions">
      ${quickAction('', 'Isi Kuesioner', 'Buka formulir penilaian', "navigate('formdata')")}
      ${quickAction('', 'Lihat Dashboard', 'Lihat hasil penilaian tersimpan', "navigate('home')")}
      ${quickAction('', 'Logout', 'Keluar dari sistem', "showModal('logoutModal')")}
    </div></div>`;
}
function infoRow(icon, label, value) {
  return `<div class="profile-info-row" style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:12px;padding:10px 0;overflow-wrap:anywhere"><span>${escapeHtml(label)}</span><span>${escapeHtml(value)}</span></div>`;
}
function quickAction(icon, title, desc, action) {
  return `<button type="button" class="btn-dark" onclick="${escapeHtml(action)}"><strong>${escapeHtml(title)}</strong><span>${escapeHtml(desc)}</span></button>`;
}
function toggleDropdown(id) {
  document.querySelectorAll('.dropdown-menu').forEach(d => { if (d.id !== id) d.classList.remove('show'); });
  document.getElementById(id)?.classList.toggle('show');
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

function categoryColors() {
  const colors = { 'PERLU PERHATIAN': '#ff5c7a', 'BURUK': '#ff5c7a', 'CUKUP': '#5cc8ff', 'BAIK': '#c8f542', 'SANGAT BAIK': '#a1a1a1' };
  return AppState.categoryCounts.map(row => colors[row.health_category] ?? '#737373');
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
  Chart.defaults.color = '#a1a1a1';
  Chart.defaults.borderColor = '#2a2a2a';
  Chart.defaults.scale.ticks.color = '#a1a1a1';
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
  if (AppState.statsStatus !== 'ready') return;
  createChart('donutChart', {
    type: 'doughnut',
    data: { labels: AppState.categoryCounts.map(row => row.health_category ?? 'Tanpa kategori'), datasets: [{ data: AppState.categoryCounts.map(row => row.count), backgroundColor: categoryColors(), borderWidth: 1 }] },
    options: { responsive: true, animation: false, cutout: '72%', plugins: { legend: { display: false } } },
  });
  createChart('barChart', {
    type: 'bar',
    data: { labels: FACTORS.map(f => f.key.toUpperCase()), datasets: [{ label: 'Rerata aktual /5', data: aggregateFactors().map(f => f.value), backgroundColor: '#5cc8ff' }] },
    options: chartOptions(),
  });
  AppState.chartsInit.home = true;
}
function initSpiderChart() {
  if (AppState.statsStatus !== 'ready') return;
  createChart('spiderChart', {
    type: 'radar',
    data: { labels: FACTORS.map(f => f.key.toUpperCase()), datasets: [{ label: 'Rerata aktual /5', data: aggregateFactors().map(f => f.value), borderColor: '#5cc8ff', backgroundColor: 'rgba(92,200,255,0.12)', pointBackgroundColor: '#5cc8ff', spanGaps: false }] },
    options: { responsive: true, animation: false, scales: { r: { min: 0, max: 5, ticks: { stepSize: 1 } } }, plugins: { legend: { display: false } } },
  });
  AppState.chartsInit.factor = true;
}
function initDistCharts() {
  if (AppState.listStatus !== 'ready') return;
  createChart('histChart', {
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
  if (AppState.statsStatus !== 'ready') {
    ['donutChart', 'barChart', 'spiderChart'].forEach(destroyChart);
    AppState.chartsInit.home = false;
    AppState.chartsInit.factor = false;
  } else {
    if (window.donutChartInst) {
      window.donutChartInst.data.labels = AppState.categoryCounts.map(row => row.health_category ?? 'Tanpa kategori');
      window.donutChartInst.data.datasets[0].data = AppState.categoryCounts.map(row => row.count);
      window.donutChartInst.data.datasets[0].backgroundColor = categoryColors();
      window.donutChartInst.update('none');
    }
    [window.barChartInst, window.spiderChartInst].forEach(chart => {
      if (chart) { chart.data.datasets[0].data = aggregateFactors().map(f => f.value); chart.update('none'); }
    });
  }
  if (AppState.listStatus !== 'ready') {
    destroyChart('histChart');
    AppState.chartsInit.distribution = false;
  }
}
function initDashboard() {
  const token = tokenNow();
  if (initPromise && dashboardToken === token) return initPromise;
  dashboardEpoch++;
  dashboardToken = token;
  requests = {};
  notificationVersion++;
  Object.keys(CHARTS).forEach(destroyChart);
  AppState.chartsInit = {};
  AppState.currentUser = null;
  AppState.sessionUserId = null;
  AppState.umkmData = [];
  AppState.filteredData = [];
  AppState.dashboardStats = null;
  AppState.factorAverages = null;
  AppState.factorStddev = null;
  AppState.categoryCounts = [];
  AppState.activeFilter = 'semua';
  AppState.search = '';
  AppState.currentPage = 1;
  AppState.page = 'home';
  AppState.listStatus = 'loading';
  AppState.statsStatus = 'loading';
  AppState.profileStatus = 'idle';
  AppState.listError = AppState.statsError = AppState.profileError = '';
  AppState.notifications = { rows: [], unread: null, status: 'idle', cursor: null, error: '', marking: false };
  const search = document.getElementById('searchInput');
  if (search) search.value = '';
  try {
    const size = Number(localStorage.getItem('nexa_page_size'));
    AppState.pageSize = [6, 12, 24].includes(size) ? size : 6;
  } catch { AppState.pageSize = 6; }
  if (window.innerWidth <= 900) closeSidebar();
  rebuildCategoryMenus();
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
    if (profileOk) await Promise.all([loadDashboardData(), loadUmkmData(), notifications]);
    else {
      AppState.statsStatus = 'error';
      AppState.listStatus = 'error';
      AppState.statsError = 'Agregat belum dimuat karena profil akun gagal diverifikasi.';
      AppState.listError = 'Daftar belum dimuat karena profil akun gagal diverifikasi.';
      await notifications;
    }
    if (isCurrent(ctx)) { applyDynamicData(); renderActiveCharts(); }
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
