// ── Auth state ─────────────────────────────────────────────────
let selectedRole    = 'owner';
let currentAuthView = 'landing';
let _regTemp        = {};

// ── View switcher ──────────────────────────────────────────────
function showView(view) {
  currentAuthView = view;
  ['landing-page','auth-page','dashboard-app'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.classList.remove('active');
  });
  if (view === 'landing') {
    if (typeof resetCategoryTheme === 'function') resetCategoryTheme();
    document.getElementById('landing-page')?.classList.add('active');
  } else if (view === 'login') {
    if (typeof resetCategoryTheme === 'function') resetCategoryTheme();
    document.getElementById('auth-page')?.classList.add('active');
    renderAuthView(view);
  } else if (view === 'register') {
    if (typeof resetCategoryTheme === 'function') resetCategoryTheme();
    document.getElementById('auth-page')?.classList.add('active');
    renderAuthView('register');
  } else if (view === 'register2') {
    // register2 legacy: redirect ke register owner (UI baru 1-step)
    if (selectedRole === 'owner') {
      document.getElementById('auth-page')?.classList.add('active');
      renderAuthView('register');
    } else {
      showView('register');
    }
  } else if (view === 'dashboard') {
    document.getElementById('dashboard-app')?.classList.add('active');
    // Buang #login / #register dari URL supaya refresh tidak memaksa balik ke form login
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    initDashboard();
    // Lanjutkan halaman terakhir yang dibuka (bukan selalu Beranda)
    let last = 'home';
    try { last = localStorage.getItem('nexa_last_page') || 'home'; } catch {}
    if (!document.getElementById('page-' + last)) last = 'home';
    navigate(last);
  } else if (view === 'logout') {
    AuthAPI.logout();
    try { localStorage.removeItem('nexa_last_page'); } catch {}
    if (typeof resetCategoryTheme === 'function') resetCategoryTheme();
    if (typeof AppState !== 'undefined') { AppState.currentUser = null; AppState.chartsInit = {}; }
    selectedRole = 'owner';
    showView('landing');
  }
}

// ── Render form container (UI NusaMetrics: role-tabs + mode-pill + form per role) ──
let _authMode = 'login';  // 'login' | 'register'

function renderAuthView(view) {
  const c = document.getElementById('auth-form-container');
  if (!c) return;

  // View mapping dari hash/redirect
  if (view === 'login') _authMode = 'login';
  else if (view === 'register' || view === 'register_employee') _authMode = 'register';
  else if (view === 'register2') { _authMode = 'register'; selectedRole = 'owner'; }
  else _authMode = 'login';

  c.innerHTML = authCardHTML();
  bindAuthEvents();
}

const ID_PROVINCES = [
  'Aceh', 'Sumatera Utara', 'Sumatera Barat', 'Riau', 'Kepulauan Riau',
  'Jambi', 'Sumatera Selatan', 'Kepulauan Bangka Belitung', 'Bengkulu', 'Lampung',
  'DKI Jakarta', 'Banten', 'Jawa Barat', 'Jawa Tengah', 'DI Yogyakarta', 'Jawa Timur',
  'Bali', 'Nusa Tenggara Barat', 'Nusa Tenggara Timur',
  'Kalimantan Barat', 'Kalimantan Tengah', 'Kalimantan Selatan', 'Kalimantan Timur', 'Kalimantan Utara',
  'Sulawesi Utara', 'Gorontalo', 'Sulawesi Tengah', 'Sulawesi Barat', 'Sulawesi Selatan', 'Sulawesi Tenggara',
  'Maluku', 'Maluku Utara',
  'Papua', 'Papua Barat', 'Papua Selatan', 'Papua Tengah', 'Papua Pegunungan', 'Papua Barat Daya'
];

function authPwEyeHTML(targetId) {
  return `
    <button type="button" class="nusa-eye-btn" data-pw-target="${targetId}" aria-label="Tampilkan atau sembunyikan kata sandi" aria-pressed="false">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
        <circle cx="12" cy="12" r="3"/>
      </svg>
    </button>`;
}

function authStrengthMeterHTML(prefix) {
  return `
    <div class="nusa-pw-meter" id="${prefix}-pw-meter" aria-live="polite">
      <div class="nusa-pw-bars">
        <span class="nusa-pw-bar"></span>
        <span class="nusa-pw-bar"></span>
        <span class="nusa-pw-bar"></span>
      </div>
      <span class="nusa-pw-label" id="${prefix}-pw-label">Min. 8</span>
    </div>`;
}

function evalPasswordStrength(pw) {
  if (!pw) return { level: 0, cls: '', text: 'Min. 8' };
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  if (pw.length < 8 || score <= 1) return { level: 1, cls: 'weak', text: 'Lemah' };
  if (score <= 3) return { level: 2, cls: 'medium', text: 'Sedang' };
  return { level: 3, cls: 'strong', text: 'Kuat' };
}

function authCardHTML() {
  const role = selectedRole;
  const mode = _authMode;
  const ownerActive = role === 'owner' ? 'active' : '';
  const pegActive = role === 'employee' ? 'active' : '';
  const provinceOpts = ID_PROVINCES.map(prov => `<option value="${prov}">${prov}</option>`).join('');

  const ownerLoginForm = `
    <form id="form-owner-login" class="auth-form ${mode==='login'?'':'is-hidden'}" novalidate>
      <div class="field">
        <div class="field-head"><label for="owner-login-email">Email Bisnis Terdaftar</label></div>
        <input type="email" id="owner-login-email" placeholder="nama@usahakita.id" autocomplete="email" required>
      </div>
      <div class="field">
        <div class="field-head">
          <label for="owner-login-password">Kata Sandi</label>
          <span class="field-sub"><a href="#" onclick="event.preventDefault();showToast('Hubungi admin UMKM jika lupa kata sandi.','info')">Lupa Kata Sandi?</a></span>
        </div>
        <div class="nusa-pw-wrap">
          <input type="password" id="owner-login-password" placeholder="••••••••" autocomplete="current-password" required>
          ${authPwEyeHTML('owner-login-password')}
        </div>
      </div>
      <p class="form-msg" id="owner-login-msg" role="alert"></p>
      <button type="submit" class="nusa-btn btn-accent">Masuk ke Dashboard Usaha</button>
      <p class="form-switch-link"><a href="#" onclick="event.preventDefault();showView('register')">Belum punya akun? <strong>Daftar sekarang</strong></a></p>
    </form>`;

  const ownerRegForm = `
    <form id="form-owner-register" class="auth-form ${mode==='register'?'':'is-hidden'}" novalidate>
      <div class="form-hint">Lengkapi data akun dan profil usaha untuk mendaftarkan UMKM Anda ke periode evaluasi aktif.</div>
      <div class="field-row">
        <div class="field">
          <div class="field-head"><label for="owner-reg-nama">Nama UMKM <span class="req">*</span></label></div>
          <input type="text" id="owner-reg-nama" placeholder="Kedai Kopi Nusantara" maxlength="150" required>
        </div>
        <div class="field">
          <div class="field-head"><label for="owner-reg-sektor">Sektor Usaha <span class="req">*</span></label></div>
          <select id="owner-reg-sektor" required>
            <option value="" disabled selected>Pilih sektor</option>
            <option value="Makanan & Minuman">Makanan &amp; Minuman</option>
            <option value="Fashion">Fashion</option>
            <option value="Grosir & Retail">Grosir &amp; Retail</option>
            <option value="Jasa & Layanan">Jasa &amp; Layanan</option>
            <option value="Pertanian & Perkebunan">Pertanian &amp; Perkebunan</option>
            <option value="Kesehatan">Kesehatan</option>
            <option value="Pendidikan">Pendidikan</option>
            <option value="Teknologi">Teknologi</option>
          </select>
        </div>
      </div>
      <div class="field-row">
        <div class="field">
          <div class="field-head"><label for="owner-reg-lokasi">Provinsi <span class="req">*</span></label></div>
          <select id="owner-reg-lokasi" required>
            <option value="" disabled selected>Pilih provinsi</option>
            ${provinceOpts}
          </select>
        </div>
        <div class="field">
          <div class="field-head">
            <label for="owner-reg-omzet">Omzet per Bulan</label>
            <span class="field-sub">Opsional</span>
          </div>
          <div class="nusa-prefix-wrap">
            <span class="nusa-prefix">Rp</span>
            <input type="number" id="owner-reg-omzet" placeholder="Contoh: 5000000" min="0" step="1" inputmode="numeric">
          </div>
        </div>
      </div>
      <div class="field">
        <div class="field-head"><label for="owner-reg-email">Email Bisnis <span class="req">*</span></label></div>
        <input type="email" id="owner-reg-email" placeholder="nama@usahaku.id" autocomplete="email" maxlength="180" required>
      </div>
      <div class="field-row">
        <div class="field">
          <div class="field-head">
            <label for="owner-reg-password">Kata Sandi <span class="req">*</span></label>
          </div>
          <div class="nusa-pw-wrap">
            <input type="password" id="owner-reg-password" placeholder="Min. 8 karakter" autocomplete="new-password" minlength="8" required>
            ${authPwEyeHTML('owner-reg-password')}
          </div>
          ${authStrengthMeterHTML('owner')}
        </div>
        <div class="field">
          <div class="field-head"><label for="owner-reg-password-confirm">Ulangi Kata Sandi <span class="req">*</span></label></div>
          <div class="nusa-pw-wrap">
            <input type="password" id="owner-reg-password-confirm" placeholder="Ketik ulang sandi" autocomplete="new-password" minlength="8" required>
            ${authPwEyeHTML('owner-reg-password-confirm')}
          </div>
        </div>
      </div>
      <label class="nusa-check-row" for="owner-reg-agree">
        <input type="checkbox" id="owner-reg-agree" required>
        <span>Saya memastikan informasi yang saya isi benar dan ingin membuat akun NusaMetrics.</span>
      </label>
      <p class="form-msg" id="owner-register-msg" role="alert"></p>
      <button type="submit" class="nusa-btn btn-accent">Daftarkan Usaha</button>
      <p class="form-switch-link"><a href="#" onclick="event.preventDefault();showView('login')">Sudah punya akun? <strong>Masuk di sini</strong></a></p>
    </form>`;

  const pegLoginForm = `
    <form id="form-pegawai-login" class="auth-form ${mode==='login'?'':'is-hidden'}" novalidate>
      <div class="form-hint">Masuk untuk pegawai yang sudah terdaftar di salah satu usaha. Gunakan email dan kata sandi Anda saat bergabung.</div>
      <div class="field">
        <div class="field-head"><label for="peg-login-email">Email</label></div>
        <input type="email" id="peg-login-email" placeholder="email@contoh.id" autocomplete="email" required>
      </div>
      <div class="field">
        <div class="field-head">
          <label for="peg-login-password">Kata Sandi</label>
          <span class="field-sub"><a href="#" onclick="event.preventDefault();showToast('Hubungi pemilik usaha jika lupa kata sandi.','info')">Lupa Kata Sandi?</a></span>
        </div>
        <div class="nusa-pw-wrap">
          <input type="password" id="peg-login-password" placeholder="••••••••" autocomplete="current-password" required>
          ${authPwEyeHTML('peg-login-password')}
        </div>
      </div>
      <p class="form-msg" id="peg-login-msg" role="alert"></p>
      <button type="submit" class="nusa-btn btn-accent">Masuk sebagai Pegawai</button>
      <p class="form-switch-link"><a href="#" onclick="event.preventDefault();showView('register')">Belum punya akun? <strong>Daftar sekarang</strong></a></p>
    </form>`;

  const pegRegForm = `
    <form id="form-pegawai-register" class="auth-form ${mode==='register'?'':'is-hidden'}" novalidate>
      <div class="form-hint">Masukkan <strong>kode undangan</strong> dari pemilik usaha Anda. Jika Anda membuka tautan undangan (Magic Link), kode terisi otomatis.</div>
      <div class="field">
        <div class="field-head"><label for="peg-reg-kode">Kode Undangan <span class="req">*</span></label></div>
        <input type="text" id="peg-reg-kode" class="mono" placeholder="NUSA-XXXXX" autocomplete="off" maxlength="32" required>
      </div>
      <div class="invite-status is-hidden" id="invite-status">
        <div class="invite-status-line mono" id="invite-status-text"></div>
      </div>
      <div class="field">
        <div class="field-head"><label for="peg-reg-nama">Nama Lengkap Anda <span class="req">*</span></label></div>
        <input type="text" id="peg-reg-nama" autocomplete="name" placeholder="Nama lengkap pegawai" required>
      </div>
      <div class="field">
        <div class="field-head"><label for="peg-reg-email">Email Anda <span class="req">*</span></label></div>
        <input type="email" id="peg-reg-email" autocomplete="email" placeholder="email@contoh.id" maxlength="180" required>
      </div>
      <div class="field-row">
        <div class="field">
          <div class="field-head"><label for="peg-reg-password">Kata Sandi <span class="req">*</span></label></div>
          <div class="nusa-pw-wrap">
            <input type="password" id="peg-reg-password" autocomplete="new-password" placeholder="Min. 8 karakter" minlength="8" required>
            ${authPwEyeHTML('peg-reg-password')}
          </div>
          ${authStrengthMeterHTML('peg')}
        </div>
        <div class="field">
          <div class="field-head"><label for="peg-reg-password-confirm">Ulangi Kata Sandi <span class="req">*</span></label></div>
          <div class="nusa-pw-wrap">
            <input type="password" id="peg-reg-password-confirm" autocomplete="new-password" placeholder="Ketik ulang kata sandi" minlength="8" required>
            ${authPwEyeHTML('peg-reg-password-confirm')}
          </div>
        </div>
      </div>
      <label class="nusa-check-row" for="peg-reg-agree">
        <input type="checkbox" id="peg-reg-agree" required>
        <span>Saya memastikan informasi yang saya isi benar dan ingin membuat akun NusaMetrics.</span>
      </label>
      <p class="form-msg" id="peg-register-msg" role="alert"></p>
      <button type="submit" class="nusa-btn btn-accent" id="peg-register-submit" disabled>Gabung ke Usaha</button>
      <p class="form-switch-link"><a href="#" onclick="event.preventDefault();showView('login')">Sudah punya akun? <strong>Masuk di sini</strong></a></p>
    </form>`;

  const ownerView = `
    <div class="role-view ${role==='owner'?'':'is-hidden'}" data-role="owner">
      ${ownerLoginForm}
      ${ownerRegForm}
    </div>`;
  const pegView = `
    <div class="role-view ${role==='employee'?'':'is-hidden'}" data-role="employee">
      ${pegLoginForm}
      ${pegRegForm}
    </div>`;

  return `
    <div class="auth-card">
      <div class="auth-form-head">
        <a class="auth-back-link" href="#" onclick="event.preventDefault();showView('landing')">← Kembali ke beranda</a>
        <span class="auth-session-label">Akses Aman</span>
      </div>
      <h2>${mode==='login'?'Masuk ke akun Anda':'Mulai bersama NusaMetrics'}</h2>
      <p class="auth-card-sub">${mode==='login'?'Lanjutkan pemantauan enam faktor kesehatan organisasi Anda.':'Daftarkan usaha sebagai pemilik atau gabung tim lewat kode undangan.'}</p>

      <div class="role-tabs" role="tablist" aria-label="Pilih peran">
        <button type="button" class="role-tab ${ownerActive}" data-role="owner" role="tab" aria-selected="${role==='owner'}">
          <span class="role-tab-title">Owner</span>
          <span class="role-tab-desc">Pemilik usaha</span>
        </button>
        <button type="button" class="role-tab ${pegActive}" data-role="employee" role="tab" aria-selected="${role==='employee'}">
          <span class="role-tab-title">Pegawai</span>
          <span class="role-tab-desc">Karyawan UMKM</span>
        </button>
      </div>

      <div class="mode-pill-row" aria-live="polite">
        <button type="button" class="mode-pill ${mode==='login'?'active':''}" data-mode="login">Masuk</button>
        <button type="button" class="mode-pill ${mode==='register'?'active':''}" data-mode="register">Daftar</button>
      </div>

      ${ownerView}
      ${pegView}

      <div class="form-help-box">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#2563EB" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
        <span>Butuh bantuan akses atau lupa kata sandi? Hubungi pengelola unit UMKM Anda.</span>
      </div>
    </div>`;
}

let _activeInvite = null;

function bindPasswordUI() {
  document.querySelectorAll('.nusa-eye-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const target = document.getElementById(btn.dataset.pwTarget);
      if (!target) return;
      const show = target.type === 'password';
      target.type = show ? 'text' : 'password';
      btn.setAttribute('aria-pressed', String(show));
    });
  });

  [['owner-reg-password', 'owner'], ['peg-reg-password', 'peg']].forEach(([inputId, prefix]) => {
    const inp = document.getElementById(inputId);
    const meter = document.getElementById(prefix + '-pw-meter');
    const lbl = document.getElementById(prefix + '-pw-label');
    if (!inp || !meter || !lbl) return;
    const bars = meter.querySelectorAll('.nusa-pw-bar');
    inp.addEventListener('input', () => {
      const s = evalPasswordStrength(inp.value);
      bars.forEach((b, idx) => {
        b.className = 'nusa-pw-bar' + (idx < s.level ? ' ' + s.cls : '');
      });
      lbl.textContent = s.text;
    });
  });
}

function bindAuthEvents() {
  document.querySelectorAll('.role-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      selectedRole = tab.dataset.role;
      _activeInvite = null;
      renderAuthView(_authMode);
    });
  });
  document.querySelectorAll('.mode-pill').forEach(p => {
    p.addEventListener('click', () => {
      _authMode = p.dataset.mode;
      _activeInvite = null;
      renderAuthView(_authMode);
    });
  });
  bindPasswordUI();

  // OWNER LOGIN
  const fOwnerLogin = document.getElementById('form-owner-login');
  if (fOwnerLogin) fOwnerLogin.addEventListener('submit', async e => {
    e.preventDefault();
    const msg = document.getElementById('owner-login-msg');
    const email = document.getElementById('owner-login-email').value.trim();
    const pwd = document.getElementById('owner-login-password').value;
    if (!email || !pwd) {
      msg.className = 'form-msg err';
      msg.textContent = 'Email dan kata sandi wajib diisi.';
      return;
    }
    msg.className = 'form-msg'; msg.textContent = 'Memproses...';
    try {
      const res = await AuthAPI.login({ email, password: pwd, role: 'owner' });
      if (!res.ok) {
        msg.className = 'form-msg err';
        msg.textContent = res.message || 'Login gagal. Periksa email & kata sandi.';
        return;
      }
      AppState.currentUser = normalizeUser(res.data);
      msg.className = 'form-msg ok';
      msg.textContent = 'Berhasil masuk. Mengarahkan ke dashboard...';
      setTimeout(() => showView('dashboard'), 500);
    } catch (err) {
      msg.className = 'form-msg err';
      msg.textContent = 'Tidak dapat terhubung ke server. Pastikan XAMPP aktif.';
    }
  });

  // OWNER REGISTER
  const fOwnerReg = document.getElementById('form-owner-register');
  if (fOwnerReg) fOwnerReg.addEventListener('submit', async e => {
    e.preventDefault();
    const msg = document.getElementById('owner-register-msg');
    const name = document.getElementById('owner-reg-nama').value.trim();
    const sektor = document.getElementById('owner-reg-sektor').value;
    const lokasi = document.getElementById('owner-reg-lokasi').value.trim();
    const omzetRaw = document.getElementById('owner-reg-omzet').value.trim();
    const email = document.getElementById('owner-reg-email').value.trim();
    const pwd = document.getElementById('owner-reg-password').value;
    const pwd2 = document.getElementById('owner-reg-password-confirm').value;
    const agree = document.getElementById('owner-reg-agree')?.checked;

    if (!name || !sektor || !lokasi || !email) {
      msg.className = 'form-msg err';
      msg.textContent = 'Lengkapi seluruh kolom yang wajib diisi.';
      return;
    }
    if (pwd.length < 8) {
      msg.className = 'form-msg err';
      msg.textContent = 'Kata sandi minimal 8 karakter.';
      return;
    }
    if (pwd !== pwd2) {
      msg.className = 'form-msg err';
      msg.textContent = 'Konfirmasi kata sandi tidak cocok.';
      return;
    }
    if (!agree) {
      msg.className = 'form-msg err';
      msg.textContent = 'Centang kotak persetujuan terlebih dahulu.';
      return;
    }
    const omzet = omzetRaw === '' ? null : Number(omzetRaw);
    if (omzet !== null && (!Number.isFinite(omzet) || omzet < 0)) {
      msg.className = 'form-msg err';
      msg.textContent = 'Omzet harus berupa angka positif.';
      return;
    }

    msg.className = 'form-msg'; msg.textContent = 'Memproses...';
    try {
      const res = await AuthAPI.register({
        umkm_name: name, email, password: pwd, role: 'owner',
        lokasi, sektor, omzet,
      });
      if (!res.ok) {
        msg.className = 'form-msg err';
        msg.textContent = res.message || 'Registrasi gagal.';
        return;
      }
      AppState.currentUser = normalizeUser(res.data);
      msg.className = 'form-msg ok';
      msg.textContent = `Usaha terdaftar (ID: ${res.data?.id_umkm || '-'}). Mengarahkan ke dashboard...`;
      setTimeout(() => showView('dashboard'), 600);
    } catch (err) {
      msg.className = 'form-msg err';
      msg.textContent = 'Tidak dapat terhubung ke server. Pastikan XAMPP aktif.';
    }
  });

  // PEGAWAI LOGIN
  const fPegLogin = document.getElementById('form-pegawai-login');
  if (fPegLogin) fPegLogin.addEventListener('submit', async e => {
    e.preventDefault();
    const msg = document.getElementById('peg-login-msg');
    const email = document.getElementById('peg-login-email').value.trim();
    const pwd = document.getElementById('peg-login-password').value;
    if (!email || !pwd) {
      msg.className = 'form-msg err';
      msg.textContent = 'Email dan kata sandi wajib diisi.';
      return;
    }
    msg.className = 'form-msg'; msg.textContent = 'Memproses...';
    try {
      const res = await AuthAPI.login({ email, password: pwd, role: 'employee' });
      if (!res.ok) {
        msg.className = 'form-msg err';
        msg.textContent = res.message || 'Login gagal. Periksa email & kata sandi.';
        return;
      }
      AppState.currentUser = normalizeUser(res.data);
      msg.className = 'form-msg ok';
      msg.textContent = 'Berhasil masuk. Mengarahkan ke dashboard...';
      setTimeout(() => showView('dashboard'), 500);
    } catch (err) {
      msg.className = 'form-msg err';
      msg.textContent = 'Tidak dapat terhubung ke server. Pastikan XAMPP aktif.';
    }
  });

  // PEGAWAI REGISTER via KODE UNDANGAN
  const codeInput = document.getElementById('peg-reg-kode');
  const statusBox = document.getElementById('invite-status');
  const statusText = document.getElementById('invite-status-text');
  const pegRegSubmit = document.getElementById('peg-register-submit');
  const pegEmailInput = document.getElementById('peg-reg-email');

  function renderInviteStatus(check) {
    statusBox.classList.remove('is-hidden', 'ok', 'err');
    if (check.valid) {
      _activeInvite = check;
      statusBox.classList.add('ok');
      const until = new Date(check.expires_at).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
      const emailLock = check.invited_email ? ` Khusus email: ${check.invited_email}.` : '';
      statusText.textContent = `Kode aktif untuk "${check.umkm_name}" sampai ${until}.${emailLock}`;
      if (check.invited_email && pegEmailInput && !pegEmailInput.value.trim()) {
        pegEmailInput.value = check.invited_email;
      }
      pegRegSubmit.disabled = false;
    } else {
      _activeInvite = null;
      statusBox.classList.add('err');
      statusText.textContent = check.reason || 'Kode tidak valid.';
      pegRegSubmit.disabled = true;
    }
  }

  async function checkCode() {
    const v = codeInput.value.trim().toUpperCase();
    if (!v) {
      statusBox.classList.add('is-hidden');
      _activeInvite = null;
      pegRegSubmit.disabled = true;
      return;
    }
    statusBox.classList.remove('is-hidden', 'ok', 'err');
    statusText.textContent = 'Memverifikasi kode...';
    try {
      const res = await InviteAPI.validate(v);
      if (!res.ok) {
        _activeInvite = null;
        pegRegSubmit.disabled = true;
        renderInviteStatus({ valid: false, reason: res.message || 'Kode tidak ditemukan.' });
        return;
      }
      if (res.data?.valid) {
        renderInviteStatus({
          valid: true,
          expires_at: res.data.expires_at,
          umkm_name: res.data.umkm_name,
          invited_email: res.data.invited_email || null,
          code: v,
        });
      } else {
        renderInviteStatus({ valid: false, reason: res.data?.reason || 'Kode tidak valid.' });
      }
    } catch (err) {
      _activeInvite = null;
      pegRegSubmit.disabled = true;
      statusBox.classList.remove('is-hidden');
      statusBox.classList.add('err');
      statusText.textContent = 'Gagal memverifikasi. Coba lagi.';
    }
  }

  codeInput?.addEventListener('input', checkCode);

  const fPegReg = document.getElementById('form-pegawai-register');
  if (fPegReg) fPegReg.addEventListener('submit', async e => {
    e.preventDefault();
    const msg = document.getElementById('peg-register-msg');
    if (!_activeInvite) {
      msg.className = 'form-msg err';
      msg.textContent = 'Kode undangan belum terverifikasi. Pastikan kode aktif dulu.';
      return;
    }
    const nama = document.getElementById('peg-reg-nama').value.trim();
    const email = document.getElementById('peg-reg-email').value.trim();
    const pwd = document.getElementById('peg-reg-password').value;
    const pwd2 = document.getElementById('peg-reg-password-confirm').value;
    const agree = document.getElementById('peg-reg-agree')?.checked;

    if (!nama || !email) {
      msg.className = 'form-msg err';
      msg.textContent = 'Nama lengkap dan email wajib diisi.';
      return;
    }
    if (_activeInvite.invited_email && email.toLowerCase() !== _activeInvite.invited_email.toLowerCase()) {
      msg.className = 'form-msg err';
      msg.textContent = `Kode undangan ini ditujukan untuk ${_activeInvite.invited_email}.`;
      return;
    }
    if (pwd.length < 8) {
      msg.className = 'form-msg err';
      msg.textContent = 'Kata sandi minimal 8 karakter.';
      return;
    }
    if (pwd !== pwd2) {
      msg.className = 'form-msg err';
      msg.textContent = 'Konfirmasi kata sandi tidak cocok.';
      return;
    }
    if (!agree) {
      msg.className = 'form-msg err';
      msg.textContent = 'Centang kotak persetujuan terlebih dahulu.';
      return;
    }

    msg.className = 'form-msg'; msg.textContent = 'Memproses...';
    try {
      const res = await AuthAPI.register({
        invite_code: _activeInvite.code,
        email, password: pwd, role: 'employee',
        umkm_name: nama,
      });
      if (!res.ok) {
        msg.className = 'form-msg err';
        msg.textContent = res.message || 'Registrasi gagal. Kode mungkin sudah digunakan.';
        _activeInvite = null;
        pegRegSubmit.disabled = true;
        checkCode();
        return;
      }
      AppState.currentUser = normalizeUser(res.data);
      msg.className = 'form-msg ok';
      msg.textContent = `Berhasil bergabung ke ${_activeInvite.umkm_name || 'usaha'}. Mengarahkan ke dashboard...`;
      setTimeout(() => showView('dashboard'), 600);
    } catch (err) {
      msg.className = 'form-msg err';
      msg.textContent = 'Tidak dapat terhubung ke server. Pastikan XAMPP aktif.';
    }
  });

  // Magic link (?invite=) ditangani di DOMContentLoaded — JANGAN di sini,
  // karena renderAuthView() memanggil bindAuthEvents() → rekursi tak berujung.
}

function normalizeUser(d) {
  if (!d) return null;
  const safeName = (d.umkm_name && d.umkm_name !== 'undefined') ? d.umkm_name : (d.email?.split('@')[0] || 'Pengguna');
  return {
    name: safeName,
    email: d.email,
    role: d.role,
    user_id: d.user_id,
    umkm_name: safeName,
    lokasi: d.lokasi || '',
    sektor: d.sektor || '',
    omzet: d.omzet ?? null,
    id_umkm: d.id_umkm ?? d.umkm_id ?? null,
    owner_id: d.owner_id ?? null,
  };
}

// ── Init functions ───────────────────────────────────────────────
function initLandingUI() {
  const menuBtn = document.getElementById('landingMenuBtn');
  const links = document.getElementById('landingNavLinks');
  const open = () => {
    if (!links) return;
    links.classList.toggle('open');
    menuBtn.setAttribute('aria-expanded', String(links.classList.contains('open')));
  };
  menuBtn?.addEventListener('click', open);
}

function initSlideConfirm() {
  const root = document.getElementById('slideConfirm');
  if (!root) return;
  const thumb = root.querySelector('.slide-thumb');
  const label = root.querySelector('.slide-label');
  const max = root.querySelector('.slide-track');
  let dragging = false;
  let startX = 0, startLeft = 0;
  let done = false;

  const setLeft = (x) => {
    const m = max.getBoundingClientRect();
    let left = x - startX + startLeft;
    left = Math.max(0, Math.min(m.width, left));
    const pct = Math.round((left / m.width) * 100);
    thumb.style.left = pct + '%';
    label.textContent = pct >= 95 ? 'Sudah yakin' : 'Geser untuk konfirmasi';
    if (pct >= 95 && !done) {
      done = true;
      root.classList.add('is-done');
      setTimeout(() => {
        root.classList.remove('is-done');
      }, 200);
    }
  };

  const finish = () => {
    const m = max.getBoundingClientRect();
    const cur = thumb.getBoundingClientRect();
    const next = m.left + m.width;
    if (cur.right >= next - 5 && !done) {
      done = true;
      root.classList.add('is-done');
      setTimeout(() => {
        root.classList.remove('is-done');
      }, 200);
    }
  };

  const onDown = (e) => {
    if (done) return;
    dragging = true;
    startX = e.clientX || (e.touches && e.touches[0] ? e.touches[0].clientX : 0);
    const m = max.getBoundingClientRect();
    startLeft = ((parseFloat(thumb.style.left) || 0) * m.width) / 100;
    document.addEventListener('mousemove', onMove);
    document.addEventListener('touchmove', onMove);
    document.addEventListener('mouseup', onUp);
    document.addEventListener('touchend', onUp);
  };

  const onMove = (e) => {
    if (!dragging) return;
    const m = e.clientX || e.touches[0].clientX;
    setLeft(m);
  };

  const onUp = (e) => {
    dragging = false;
    const m = max.getBoundingClientRect();
    const cur = thumb.getBoundingClientRect();
    const next = m.left + m.width;
    finish();
    document.removeEventListener('mousemove', onMove);
    document.removeEventListener('touchmove', onMove);
    document.removeEventListener('mouseup', onUp);
    document.removeEventListener('touchend', onUp);
  };

  thumb.addEventListener('mousedown', onDown);
  thumb.addEventListener('touchstart', onDown, { passive: true });
  max.addEventListener('mousedown', onDown);
  max.addEventListener('touchstart', onDown, { passive: true });
}

function initTaglineReveal() {
  const el = document.getElementById('taglineReveal');
  if (!el) return;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const words = el.querySelector('.tagline-text').textContent.trim().split(/\s+/);
  let span;
  const spans = [];
  words.forEach(w => {
    span = document.createElement('span');
    span.textContent = w;
    span.style.opacity = reduce ? '1' : '0.25';
    span.style.transition = reduce ? 'none' : 'opacity 0.6s ease-out';
    el.querySelector('.tagline-text').appendChild(span);
    spans.push(span);
  });
  const io = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        spans.forEach((s, i) => {
          setTimeout(() => {
            s.style.opacity = reduce ? '1' : '1';
          }, i * 80);
        });
        io.unobserve(entry.target);
      }
    });
  }, { threshold: 0.3 });
  io.observe(el);
}

// ── DOMContentLoaded ─────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  // Init UI
  initLandingUI();
  initSlideConfirm();
  initTaglineReveal();

  // ── PRIORITY: ?invite= magic link — always route to employee register,
  //    even if a session token exists (user opened the link on purpose). ──
  const params = new URLSearchParams(location.search);
  const inviteParam = params.get('invite');
  if (inviteParam) {
    selectedRole = 'employee';
    showView('register');   // showView menangani active-class + currentAuthView
    // Prefill the code + auto-validate
    const ci = document.getElementById('peg-reg-kode');
    if (ci) {
      ci.value = inviteParam.toUpperCase();
      ci.dispatchEvent(new Event('input'));
    }
    // Clean param from URL (keeps #register)
    params.delete('invite');
    history.replaceState(null, '', location.pathname + (location.hash || '#register'));
    return; // skip session restore — invite link is the intent
  }

  // Restore session from token — sesi aktif SELALU menang atas #login/#register
  const hash = location.hash.replace('#', '');
  const token = localStorage.getItem('nexa_token');
  const user = AuthAPI.getUser();
  if (token && user) {
    if (typeof AppState !== 'undefined') {
      AppState.currentUser = user;
    }
    showView('dashboard');
  } else if (hash === 'login') {
    showView('login');
  } else if (hash === 'register') {
    showView('register');
  } else {
    showView('landing');
  }

  // Pegawai register pakai invite code — tidak perlu load daftar owner.
  // (Dulu: dropdown owner. Sekarang: kode undangan NUSA-XXXXX dari owner.)
});

// Re-route on hash change (landing iframe links to index.html#login / #register)
window.addEventListener('hashchange', () => {
  const h = location.hash.replace('#', '');
  if (h === 'login') showView('login');
  else if (h === 'register') showView('register');
  else if (!h) showView('landing');
});