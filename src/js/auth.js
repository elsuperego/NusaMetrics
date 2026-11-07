// ── Auth state ─────────────────────────────────────────────────
let selectedRole    = 'owner';
let currentAuthView = 'landing';
let _regTemp        = {};
// Employee registration state
let _regOwners        = [];
let _regOwnerLoading  = false;

// ── View switcher ──────────────────────────────────────────────
function showView(view) {
  currentAuthView = view;
  ['landing-page','auth-page','dashboard-app'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.classList.remove('active');
  });
  if (view === 'landing') {
    document.getElementById('landing-page')?.classList.add('active');
  } else if (view === 'login') {
    document.getElementById('auth-page')?.classList.add('active');
    renderAuthView(view);
  } else if (view === 'register') {
    document.getElementById('auth-page')?.classList.add('active');
    if (selectedRole === 'employee') {
      loadRegistrationOwners();
    } else {
      renderAuthView('register');
    }
  } else if (view === 'register2') {
    // Guard: employee cannot use register2
    if (selectedRole === 'owner') {
      document.getElementById('auth-page')?.classList.add('active');
      renderAuthView(view);
    } else {
      showView('register');
    }
  } else if (view === 'dashboard') {
    document.getElementById('dashboard-app')?.classList.add('active');
    initDashboard();
    navigate('home');
  } else if (view === 'logout') {
    AuthAPI.logout();
    if (typeof AppState !== 'undefined') { AppState.currentUser = null; AppState.chartsInit = {}; }
    selectedRole = 'owner';
    showView('landing');
  }
}

// ── Render form container ──────────────────────────────────────
function renderAuthView(view) {
  const c = document.getElementById('auth-form-container');
  if (!c) return;
  if (view === 'login') {
    c.innerHTML = renderLoginForm();
  } else if (view === 'register') {
    if (selectedRole === 'employee') {
      c.innerHTML = renderEmployeeRegisterForm();
    } else {
      c.innerHTML = renderRegisterForm();
    }
  } else if (view === 'register2') {
    c.innerHTML = renderRegisterForm2();
  } else if (view === 'register_employee') {
    c.innerHTML = renderEmployeeRegisterForm();
  }
}

// ── Role cards HTML ────────────────────────────────────────────
function roleCardsHTML() {
  const o = selectedRole === 'owner', e = selectedRole === 'employee';
  return `
    <div class="role-selector">
      <button type="button" class="role-card ${o?'selected':''}" aria-pressed="${o}" onclick="selectRole('owner')">
        <span class="role-card-icon" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M3 9h18v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9z"/>
            <path d="M3 9V7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2"/>
          </svg>
        </span>
        <span class="role-card-title">Owner</span>
        <span class="role-card-desc">Pemilik usaha</span>
      </button>
      <button type="button" class="role-card ${e?'selected':''}" aria-pressed="${e}" onclick="selectRole('employee')">
        <span class="role-card-icon" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="8" r="4"/><path d="M20 21a8 8 0 1 0-16 0"/>
          </svg>
        </span>
        <span class="role-card-title">Pegawai</span>
        <span class="role-card-desc">Karyawan UMKM</span>
      </button>
    </div>`;
}

// ── Login form ─────────────────────────────────────────────────
function renderLoginForm() {
  return `
    <div class="auth-form-wrap">
      <h1 class="auth-title">Selamat Datang Kembali</h1>
      <p class="auth-subtitle">Akses dasbor dan laporan klinis Anda.</p>
      ${roleCardsHTML()}
      <div class="form-group">
        <label class="field-label" for="loginEmail">Email Bisnis</label>
        <div class="field-wrap">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>
          <input type="email" id="loginEmail" placeholder="email@bisnis.com" autocomplete="email">
        </div>
      </div>
      <div class="form-group">
        <div class="forgot-row">
          <label class="field-label" for="loginPassword">Kata Sandi</label>
          <button type="button" class="forgot-link" style="background:none;border:0;padding:0;cursor:pointer" onclick="showToast('Reset kata sandi melalui email belum tersedia. Hubungi pengelola aplikasi untuk bantuan.','error')">Lupa Kata Sandi?</button>
        </div>
        <div class="field-wrap">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
          <input type="password" id="loginPassword" placeholder="••••••••">
          <button type="button" class="field-eye" aria-label="Tampilkan kata sandi" aria-pressed="false" onclick="togglePwd('loginPassword', this)">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
          </button>
        </div>
      </div>
      <button class="btn-auth" id="btnLogin" onclick="handleLogin()">Masuk</button>
      <p class="auth-link-text">Belum punya akun? <a href="#auth-page" onclick="showView('register')">Daftar di sini</a></p>
    </div>`;
}

// ── Register step 1 (owner) ─────────────────────────────────────
function renderRegisterForm() {
  return `
    <div class="auth-form-wrap">
      <h1 class="auth-title">Daftarkan Organisasi Anda</h1>
      <p class="auth-subtitle">Mulai langkah baru menuju manajemen data yang presisi.</p>
      ${roleCardsHTML()}
      <div class="form-group">
        <label class="field-label" for="regName">Nama UMKM</label>
        <div class="field-wrap">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>
          <input type="text" id="regName" placeholder="PT. Medika Digital Nusantara" value="${_regTemp.name||''}">
        </div>
      </div>
      <div class="form-group">
        <label class="field-label" for="regEmail">Email Bisnis</label>
        <div class="field-wrap">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>
          <input type="email" id="regEmail" placeholder="admin@nexaumkm.com" value="${_regTemp.email||''}">
        </div>
      </div>
      <div class="form-group-half">
        <div>
          <label class="field-label" for="regPwd">Kata Sandi</label>
          <div class="field-wrap">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
            <input type="password" id="regPwd" placeholder="Min. 8 karakter">
          </div>
        </div>
        <div>
          <label class="field-label" for="regPwdConfirm">Konfirmasi Kata Sandi</label>
          <div class="field-wrap">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
            <input type="password" id="regPwdConfirm" placeholder="Ulangi kata sandi">
          </div>
        </div>
      </div>
      <div class="checkbox-wrap">
        <input type="checkbox" id="regAgree">
        <label class="checkbox-label" for="regAgree">Saya menyetujui <a>Syarat &amp; Ketentuan</a> serta <a>Kebijakan Privasi</a> StatUMKM.</label>
      </div>
      <button class="btn-auth" id="btnReg1" onclick="handleRegisterStep1()">Lanjut →</button>
      <p class="auth-link-text">Sudah memiliki akun? <a href="#auth-page" onclick="showView('login')">Masuk di sini</a></p>
    </div>`;
}

// ── Register step 2 (owner only) ─────────────────────────────────
function renderRegisterForm2() {
  return `
    <div class="auth-form-wrap">
      <h1 class="auth-title">Registrasi Profil Bisnis</h1>
      <p class="auth-subtitle">Lengkapi informasi dasar untuk memulai analisis kesehatan UMKM Anda.</p>
      <div class="form-group">
        <label class="field-label" for="reg2Name">Nama UMKM</label>
        <div class="field-wrap">
          <input type="text" id="reg2Name" placeholder="Masukkan nama resmi bisnis Anda" value="${_regTemp.name||''}">
        </div>
      </div>
      <div class="form-group-half">
        <div>
          <label class="field-label" for="reg2Lokasi">Lokasi UMKM</label>
          <div class="field-wrap">
            <select id="reg2Lokasi">
              <option value="">Pilih Provinsi/Kota</option>
              <option>DKI Jakarta</option><option>Jawa Barat</option><option>Jawa Tengah</option>
              <option>Jawa Timur</option><option>Banten</option><option>Bali</option>
              <option>Sumatera Utara</option><option>Sulawesi Selatan</option><option>Kalimantan Timur</option>
              <option>Kalimantan Selatan</option><option>Nusa Tenggara Barat</option><option>Lampung</option>
            </select>
          </div>
        </div>
        <div>
          <label class="field-label" for="reg2Sektor">Sektor UMKM</label>
          <div class="field-wrap">
            <select id="reg2Sektor">
              <option value="">Pilih Bidang Industri</option>
              <option>Kuliner &amp; Makanan</option><option>Fashion &amp; Kerajinan</option>
              <option>Perdagangan Ritel</option><option>Jasa &amp; Layanan</option>
              <option>Pertanian &amp; Perkebunan</option><option>Teknologi</option>
              <option>Kesehatan</option><option>Pendidikan</option>
            </select>
          </div>
        </div>
      </div>
      <div class="form-group">
        <label class="field-label" for="reg2Omzet">Omzet per Bulan</label>
        <div class="field-number-wrap">
          <span class="field-prefix">IDR</span>
          <input type="number" id="reg2Omzet" placeholder="0" min="0">
        </div>
        <div class="field-hint">Estimasi rata-rata pendapatan dalam 6 bulan terakhir.</div>
      </div>
      <button class="btn-auth" id="btnReg2" onclick="handleRegisterStep2()">Simpan &amp; Daftar Akun →</button>
      <p class="auth-link-text"><a href="#auth-page" onclick="showView('register')">← Kembali</a></p>
    </div>`;
}

// ── Register step 1 (employee - one step) ──────────────────────
function renderEmployeeRegisterForm() {
  return `
    <div class="auth-form-wrap">
      <h1 class="auth-title">Daftar sebagai Pegawai</h1>
      <p class="auth-subtitle">Daftar langsung ke UMKM tempat Anda bekerja.</p>
      ${roleCardsHTML()}
      <div class="form-group">
        <label class="field-label" for="regOwner">Nama UMKM (Pilih Terdaftar)</label>
        <div class="field-wrap">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 9h18v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9z"/><path d="M3 9V7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2"/></svg>
          <select id="regOwner" onchange="onOwnerSelect()" ${(_regOwnerLoading || !_regOwners.length) ? 'disabled' : ''}>
            <option value="">${_regOwnerLoading ? 'Memuat daftar UMKM...' : _regOwners.length === 0 ? 'Belum ada UMKM terdaftar oleh Owner' : '-- Pilih UMKM Tempat Anda Bekerja --'}</option>
            ${_regOwners.map(o => `<option value="${o.id}">${escapeHtml(o.umkm_name)}${o.lokasi ? ' (' + escapeHtml(o.lokasi) + ')' : ''}</option>`).join('')}
          </select>
        </div>
        <span id="regOwnerStatus" class="field-status ${(_regOwners.length === 0 && !_regOwnerLoading) ? 'empty' : ''}" style="display:block;margin-top:6px;font-size:12px;color:var(--mute)">
          ${_regOwners.length === 0 && !_regOwnerLoading ? 'Belum ada Owner yang mendaftarkan UMKM. Hubungi Owner Anda untuk mendaftar terlebih dahulu.' : 'Pilih UMKM yang sudah didaftarkan oleh Owner Anda.'}
        </span>
        <button id="btnRetryOwners" type="button" class="btn-retry" onclick="loadRegistrationOwners()" ${_regOwners.length > 0 ? 'hidden' : ''} style="margin-top:8px;padding:6px 12px;font-size:12px;cursor:pointer;background:var(--ink-4);border:1px solid var(--line);border-radius:6px;color:var(--paper)">Muat Ulang Daftar UMKM</button>
      </div>
      <div class="form-group">
        <label class="field-label" for="regEmail">Email Pegawai</label>
        <div class="field-wrap">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>
          <input type="email" id="regEmail" placeholder="pegawai@bisnis.com" value="${escapeHtml(_regTemp.email||'')}">
        </div>
      </div>
      <div class="form-group-half">
        <div>
          <label class="field-label" for="regPwd">Kata Sandi</label>
          <div class="field-wrap">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
            <input type="password" id="regPwd" placeholder="Min. 8 karakter">
          </div>
        </div>
        <div>
          <label class="field-label" for="regPwdConfirm">Konfirmasi Kata Sandi</label>
          <div class="field-wrap">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
            <input type="password" id="regPwdConfirm" placeholder="Ulangi kata sandi">
          </div>
        </div>
      </div>
      <div class="checkbox-wrap">
        <input type="checkbox" id="regAgree">
        <label class="checkbox-label" for="regAgree">Saya menyetujui <a>Syarat &amp; Ketentuan</a> serta <a>Kebijakan Privasi</a> StatUMKM.</label>
      </div>
      <button class="btn-auth" id="btnReg1" onclick="handleEmployeeRegister()">Daftar &amp; Masuk</button>
      <p class="auth-link-text">Sudah punya akun? <a href="#auth-page" onclick="showView('login')">Masuk di sini</a></p>
    </div>`;
}

// ── Select role ────────────────────────────────────────────────
function selectRole(role) {
  selectedRole = role;
  _regTemp = {};
  if (currentAuthView === 'register') {
    if (role === 'employee') {
      loadRegistrationOwners();
    } else {
      renderAuthView('register');
    }
  } else {
    renderAuthView(currentAuthView);
  }
  document.querySelector('#auth-form-container .role-card.selected')?.focus({ preventScroll: true });
}

function togglePwd(id, button) {
  const el = document.getElementById(id);
  if (!el) return;
  const visible = el.type === 'password';
  el.type = visible ? 'text' : 'password';
  if (button) {
    button.setAttribute('aria-pressed', String(visible));
    button.setAttribute('aria-label', visible ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi');
  }
}

// ── Set button loading ─────────────────────────────────────────
function setLoading(btnId, loading, text = '') {
  const btn = document.getElementById(btnId);
  if (!btn) return;
  btn.disabled = loading;
  btn.textContent = loading ? 'Memproses...' : text;
}

// ── HANDLE LOGIN ───────────────────────────────────────────────
async function handleLogin() {
  const email = (document.getElementById('loginEmail')?.value || '').trim();
  const pwd   = (document.getElementById('loginPassword')?.value || '').trim();
  if (!email || !pwd) { showToast('Harap isi email dan kata sandi.', 'error'); return; }

  setLoading('btnLogin', true, 'Masuk');
  try {
    const res = await AuthAPI.login({ email, password: pwd, role: selectedRole });
    if (!res.ok) {
      showToast(res.message || 'Login gagal.', 'error');
      setLoading('btnLogin', false, 'Masuk');
      return;
    }
    const safeName = (res.data?.umkm_name && res.data.umkm_name !== 'undefined')
      ? res.data.umkm_name
      : res.data?.email?.split('@')[0] || 'Pengguna';
    AppState.currentUser = {
      name:      safeName,
      email:     res.data?.email      || email,
      role:      res.data?.role       || selectedRole,
      user_id:   res.data?.user_id,
      umkm_name: safeName,
      lokasi:    res.data?.lokasi     || '',
      sektor:    res.data?.sektor     || '',
      omzet:     res.data?.omzet      ?? null,
    };
    showToast(`Login berhasil! Selamat datang, ${safeName}.`, 'success');
    setTimeout(() => showView('dashboard'), 400);
  } catch(e) {
    showToast('Tidak dapat terhubung ke server.', 'error');
    setLoading('btnLogin', false, 'Masuk');
  }
}

// ── HANDLE REGISTER STEP 1 (Owner) ─────────────────────────────
async function handleRegisterStep1() {
  const name  = (document.getElementById('regName')?.value  || '').trim();
  const email = (document.getElementById('regEmail')?.value || '').trim();
  const pwd   = (document.getElementById('regPwd')?.value   || '').trim();
  const pwdC  = (document.getElementById('regPwdConfirm')?.value || '').trim();
  const agree = document.getElementById('regAgree')?.checked;

  if (!name)  { showToast('Nama UMKM wajib diisi.', 'error'); return; }
  if (!email || !email.includes('@')) { showToast('Format email tidak valid.', 'error'); return; }
  if (pwd.length < 8) { showToast('Kata sandi minimal 8 karakter.', 'error'); return; }
  if (pwd !== pwdC)   { showToast('Kata sandi tidak cocok.', 'error'); return; }
  if (!agree)         { showToast('Harap setujui syarat & ketentuan.', 'error'); return; }

  _regTemp = { name, email, pwd, role: selectedRole };
  showView('register2');
}

// ── HANDLE REGISTER STEP 2 (Owner only) ────────────────────────
async function handleRegisterStep2() {
  const lokasi = document.getElementById('reg2Lokasi')?.value;
  const sektor = document.getElementById('reg2Sektor')?.value;
  const omzet  = document.getElementById('reg2Omzet')?.value;
  const nameField = (document.getElementById('reg2Name')?.value || '').trim();
  // Gunakan nama dari step 1 jika field kosong
  const finalName = nameField || _regTemp.name || '';

  if (!finalName) { showToast('Nama UMKM wajib diisi.', 'error'); return; }
  if (!lokasi)    { showToast('Pilih lokasi UMKM.', 'error'); return; }
  if (!sektor)    { showToast('Pilih sektor UMKM.', 'error'); return; }

  setLoading('btnReg2', true, 'Simpan & Daftar Akun →');
  try {
    const res = await AuthAPI.register({
      umkm_name: finalName,
      email:     _regTemp.email,
      password:  _regTemp.pwd,
      role:      _regTemp.role || selectedRole,
      lokasi,
      sektor,
      omzet: omzet ? parseInt(omzet) : null,
    });

    if (!res.ok) {
      showToast(res.message || 'Registrasi gagal.', 'error');
      setLoading('btnReg2', false, 'Simpan & Daftar Akun →');
      return;
    }

    // Pastikan nama tidak pernah undefined
    const savedName = res.data?.umkm_name || finalName || _regTemp.email?.split('@')[0] || 'Pengguna';

    AppState.currentUser = {
      name:      savedName,
      email:     res.data?.email     || _regTemp.email,
      role:      res.data?.role      || _regTemp.role,
      user_id:   res.data?.user_id,
      umkm_name: savedName,
      lokasi:    res.data?.lokasi    || lokasi || '',
      sektor:    res.data?.sektor    || sektor || '',
      omzet:     res.data?.omzet     ?? (omzet ? parseInt(omzet) : null),
    };
    _regTemp = {};
    showToast(`Registrasi berhasil! Selamat datang, ${savedName}.`, 'success');
    setTimeout(() => showView('dashboard'), 400);
  } catch(e) {
    showToast('Tidak dapat terhubung ke server. Pastikan XAMPP aktif.', 'error');
    setLoading('btnReg2', false, 'Simpan & Daftar Akun →');
  }
}

// ── HANDLE EMPLOYEE REGISTER (One-step) ────────────────────────
let _regSubmitting = false;
async function handleEmployeeRegister() {
  const ownerId = document.getElementById('regOwner')?.value;
  const email = (document.getElementById('regEmail')?.value || '').trim();
  const pwd   = (document.getElementById('regPwd')?.value   || '').trim();
  const pwdC  = (document.getElementById('regPwdConfirm')?.value || '').trim();
  const agree = document.getElementById('regAgree')?.checked;

  if (!ownerId) { showToast('Pilih UMKM tempat bekerja.', 'error'); return; }
  if (!email || !email.includes('@')) { showToast('Format email tidak valid.', 'error'); return; }
  if (pwd.length < 8) { showToast('Kata sandi minimal 8 karakter.', 'error'); return; }
  if (pwd !== pwdC)   { showToast('Kata sandi tidak cocok.', 'error'); return; }
  if (!agree)         { showToast('Harap setujui syarat & ketentuan.', 'error'); return; }

  // Guard: double submission
  if (_regSubmitting) return;
  _regSubmitting = true;
  setLoading('btnReg1', true, 'Memproses...');

  try {
    const res = await AuthAPI.register({
      owner_id: parseInt(ownerId),
      email,
      password: pwd,
      role: 'employee'
    });

    if (!res.ok) {
      showToast(res.message || 'Registrasi gagal.', 'error');
      setLoading('btnReg1', false, 'Daftar & Masuk');
      _regSubmitting = false;
      return;
    }

    // Set current user from registration response (already stored by AuthAPI.register)
    AppState.currentUser = res.data || { 
      email, 
      role: 'employee',
      owner_id: parseInt(ownerId)
    };
    _regTemp = {};
    _regSubmitting = false;
    showToast('Registrasi berhasil! Selamat datang.', 'success');
    setTimeout(() => showView('dashboard'), 400);
  } catch(e) {
    showToast('Tidak dapat terhubung ke server.', 'error');
    setLoading('btnReg1', false, 'Daftar & Masuk');
    _regSubmitting = false;
  }
}

// ── Load UMKM owners for employee registration ─────────────────
async function loadRegistrationOwners() {
  _regOwnerLoading = true;
  renderAuthView('register_employee');
  
  try {
    const res = await AuthAPI.getUmkmOwners();
    if (res.ok && res.data?.rows) {
      _regOwners = res.data.rows;
    } else {
      _regOwners = [];
    }
  } catch(e) {
    _regOwners = [];
  } finally {
    _regOwnerLoading = false;
    renderAuthView('register_employee');
  }
}

// Handler for owner select change
function onOwnerSelect() {
  const select = document.getElementById('regOwner');
  const status = document.getElementById('regOwnerStatus');
  if (select && select.value) {
    if (status) {
      status.textContent = `Terpilih: ${select.options[select.selectedIndex].text}`;
      status.style.color = 'var(--lime)';
    }
  } else {
    if (status) {
      status.textContent = 'Pilih UMKM yang sudah didaftarkan oleh Owner Anda.';
      status.style.color = 'var(--mute)';
    }
  }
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

  // Restore session from token
  const token = localStorage.getItem('nexa_token');
  const user = AuthAPI.getUser();
  if (token && user) {
    if (typeof AppState !== 'undefined') {
      AppState.currentUser = user;
    }
    // Load dashboard after short delay
    setTimeout(() => showView('dashboard'), 100);
  } else {
    showView('landing');
  }

  // Load owners for employee registration (if on that view)
  if (currentAuthView === 'register' && selectedRole === 'employee') {
    loadRegistrationOwners();
  }
});