// ── Question definitions ───────────────────────────────────────
const OWNER_QUESTIONS = {
  INS:{ key:'INS',label:'Sumber Daya (INS) - Institutional Resources',color:'var(--nusa-accent)',bgColor:'var(--nusa-accent-soft)',
    icon:`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>`,
    description:'Ketersediaan sumber daya kelembagaan dan dukungan eksternal untuk bisnis.',type:'radio3',maxVal:3,
    questions:[
      {id:'ins_oh1',text:'Apakah bisnis Anda memiliki Nomor Induk Berusaha (NIB)?',options:['1 = Tidak','2 = Dalam Proses','3 = Ya']},
      {id:'ins_oh2',text:'Apakah Anda pernah menerima bantuan pendanaan dari pemerintah?',options:['1 = Tidak','2 = Dalam Proses','3 = Ya']},
      {id:'ins_oh3',text:'Apakah Anda pernah mengikuti kegiatan yang diselenggarakan pemerintah?',options:['1 = Tidak','2 = Dalam Proses','3 = Ya']},
      {id:'ins_oh4',text:'Apakah Anda berkolaborasi dengan pedagang atau bisnis lain?',options:['1 = Tidak','2 = Dalam Proses','3 = Ya']},
      {id:'ins_oh5',text:'Apakah Anda menggunakan pemasaran digital untuk mempromosikan bisnis?',options:['1 = Tidak','2 = Dalam Proses','3 = Ya']},
      {id:'ins_oh6',text:'Apa sumber modal keuangan utama bisnis Anda?',options:['1 = Modal Sendiri','2 = Keluarga','3 = Bank/Kredit']},
    ]},
  OPS:{ key:'OPS',label:'Inovasi (OPS) - Operational Stability',color:'var(--nusa-accent)',bgColor:'var(--nusa-accent-soft)',
    icon:`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>`,
    description:'Stabilitas operasional dan kemampuan bisnis mengelola proses sehari-hari.',type:'likert5',maxVal:5,
    questions:[
      {id:'ops_oh26',text:'Modal kerja mencukupi untuk operasional bisnis sehari-hari'},
      {id:'ops_oh27',text:'Perusahaan mampu membayar gaji karyawan tepat waktu'},
      {id:'ops_oh28',text:'Peralatan/mesin dalam kondisi baik dan berfungsi optimal'},
      {id:'ops_oh29',text:'Rantai pasokan bisnis berjalan lancar tanpa gangguan signifikan'},
      {id:'ops_oh30',text:'Permintaan produk/jasa dapat diprediksi dengan baik'},
      {id:'ops_oh31',text:'Kualitas hubungan jangka panjang bisnis dengan pelanggan sangat baik'},
    ]},
  ECT:{ key:'ECT',label:'Eksternal (ECT) - Economic Connectivity',color:'var(--nusa-accent)',bgColor:'var(--nusa-accent-soft)',
    icon:`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></svg>`,
    description:'Kinerja ekonomi dan konektivitas bisnis dengan pasar eksternal.',type:'likert5',maxVal:5,
    questions:[
      {id:'ect_oh32',text:'Kemampuan bisnis kami menjangkau pasar atau pelanggan baru sangat baik'},
      {id:'ect_oh33',text:'Pertumbuhan penjualan bisnis kami selama setahun terakhir sangat memuaskan'},
      {id:'ect_oh34',text:'Liabilitas bisnis kami (pinjaman, utang) sangat dapat dikelola'},
      {id:'ect_oh35',text:'Situasi arus kas bisnis kami sangat sehat dan stabil'},
    ]},
};

const EMPLOYEE_QUESTIONS = {
  OV:{ key:'OV',label:'Budaya (OV) - Organizational Values',color:'var(--nusa-accent)',bgColor:'var(--nusa-accent-soft)',
    icon:`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>`,
    description:'Evaluasi terhadap nilai-nilai organisasi, budaya, dan integritas.',type:'likert5',maxVal:5,
    questions:[
      {id:'ov_oh18',text:'Saya merasa bebas membicarakan kesulitan kerja dengan pemimpin atau rekan saya'},
      {id:'ov_oh19',text:'Suasana di tempat kerja saya positif dan mendukung'},
      {id:'ov_oh20',text:'Semangat kerja karyawan di tempat kerja saya umumnya tinggi'},
      {id:'ov_oh21',text:'Karyawan di tempat kerja saya saling membantu saat dibutuhkan'},
      {id:'ov_oh22',text:'Tingkat kepercayaan antar karyawan di tempat kerja saya sangat kuat'},
      {id:'ov_oh23',text:'Kerja tim di tempat kerja saya sangat efektif'},
      {id:'ov_oh24',text:'Karyawan di tempat kerja saya saling menghormati'},
      {id:'ov_oh25',text:'Karyawan di tempat kerja saya memandang pekerjaan sebagai bentuk dedikasi'},
    ]},
  LDI:{ key:'LDI',label:'Kepemimpinan (LDI) - Leader Involvement',color:'var(--nusa-accent)',bgColor:'var(--nusa-accent-soft)',
    icon:`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="4"/><path d="M20 21a8 8 0 1 0-16 0"/></svg>`,
    description:'Sejauh mana manajemen terlibat aktif dalam operasional dan pengembangan SDM.',type:'likert5',maxVal:5,
    questions:[
      {id:'ldi_oh7', text:'Pemimpin Anda terhubung dengan karyawan secara personal'},
      {id:'ldi_oh8', text:'Pemimpin Anda bertindak sebagai panutan bagi karyawan'},
      {id:'ldi_oh9', text:'Pemimpin Anda terbuka untuk menerapkan ide atau saran dari karyawan'},
      {id:'ldi_oh10',text:'Pemimpin Anda terlibat langsung dalam pekerjaan sehari-hari'},
      {id:'ldi_oh11',text:'Pemimpin Anda aktif berpartisipasi dalam melatih karyawan baru'},
      {id:'ldi_oh12',text:'Pemimpin Anda memperlakukan karyawan secara adil dalam memberi sanksi dan penghargaan'},
    ]},
  WEQ:{ key:'WEQ',label:'Proses (WEQ) - Work Environment Quality',color:'var(--nusa-accent)',bgColor:'var(--nusa-accent-soft)',
    icon:`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`,
    description:'Kualitas lingkungan dan proses kerja yang mendukung produktivitas karyawan.',type:'likert5',maxVal:5,
    questions:[
      {id:'weq_oh13',text:'Tempat kerja bebas dari kecelakaan kerja'},
      {id:'weq_oh14',text:'Saya puas dengan jam kerja yang ditetapkan di perusahaan ini'},
      {id:'weq_oh15',text:'Beban kerja saya dapat dikelola dengan baik'},
      {id:'weq_oh16',text:'Kondisi kerja fisik (kebisingan, pencahayaan, suhu) nyaman'},
      {id:'weq_oh17',text:'Sebagian besar karyawan bertanggung jawab dan jarang absen tanpa alasan sah'},
    ]},
};

// ── Timer ──────────────────────────────────────────────────────
let _formStartTime = null;

function getCurrentRole() {
  try { return AppState.currentUser?.role || 'owner'; } catch { return 'owner'; }
}
function getActiveGroups() {
  const r = getCurrentRole();
  return r === 'employee'
    ? [EMPLOYEE_QUESTIONS.OV, EMPLOYEE_QUESTIONS.LDI, EMPLOYEE_QUESTIONS.WEQ]
    : [OWNER_QUESTIONS.INS, OWNER_QUESTIONS.OPS, OWNER_QUESTIONS.ECT];
}

// ── Build sidebar calc rows ────────────────────────────────────
function buildCalcRows() {
  const c = document.getElementById('calcRows');
  if (!c) return;
  c.innerHTML = getActiveGroups().map(g => `
    <div style="margin-bottom:14px">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px">
        <span style="font-size:11px;font-weight:600;color:var(--mute)">${g.label.split(' - ')[0]}</span>
        <span style="font-size:13px;font-weight:800;color:${g.color}" id="calc-${g.key}">--</span>
      </div>
      <div style="height:7px;background:var(--ink-3);border-radius:20px;overflow:hidden">
        <div id="bar-${g.key}" style="height:100%;width:0%;background:${g.color};border-radius:20px;transition:width 0.5s cubic-bezier(0.4,0,0.2,1)"></div>
      </div>
    </div>`).join('') + `
    <div style="border-top:1px solid var(--line);padding-top:12px;margin-top:8px;display:flex;justify-content:space-between;align-items:center">
      <span style="font-size:12px;font-weight:700;color:var(--paper)">Pratinjau Skor (Belum Disimpan)</span>
      <span style="font-size:20px;font-weight:800;color:var(--sky)" id="calc-avg">--</span>
    </div>`;
}

// ── Build form sections ────────────────────────────────────────
function buildFormSections() {
  const c = document.getElementById('formMainContent');
  if (!c) return;
  const role = getCurrentRole();
  const groups = getActiveGroups();
  const rl = role === 'employee' ? 'Pegawai UMKM' : 'Pemilik Usaha (Owner)';

  let html = `<div class="form-role-banner">
    <div class="form-role-icon" aria-hidden="true">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="4"/><path d="M20 21a8 8 0 1 0-16 0"/></svg>
    </div>
    <div>
      <div class="form-role-title">Formulir Penilaian: ${rl}</div>
      <div class="form-role-sub">Pilih skor yang paling menggambarkan kondisi usaha Anda saat ini</div>
    </div>
  </div>`;
  groups.forEach(g => { html += buildSectionHTML(g); });
  c.innerHTML = html;

  c.querySelectorAll('input[type="radio"]').forEach(r => {
    r.addEventListener('change', updateLiveCalc);
  });

  // Start timer when form is first interacted
  c.addEventListener('change', () => {
    if (!_formStartTime) _formStartTime = Date.now();
  }, { once: true });
}

// ── Build one section ──────────────────────────────────────────
function buildSectionHTML(cfg) {
  const h5 = cfg.type === 'likert5' ? `
    <div class="likert-scale-legend" aria-hidden="true">
      <span class="likert-anchor"><strong>1</strong> Sangat Tidak Setuju</span>
      <span class="likert-anchor-sep">&middot;</span>
      <span class="likert-anchor"><strong>3</strong> Netral</span>
      <span class="likert-anchor-sep">&middot;</span>
      <span class="likert-anchor"><strong>5</strong> Sangat Setuju</span>
    </div>` : '';
  const rows = cfg.questions.map((q,i) => buildRow(q,cfg.type,i)).join('');
  return `<div class="form-section">
    <div class="section-header">
      <div class="section-icon">${cfg.icon}</div>
      <div><div class="section-title">${cfg.label}</div><div class="section-sub">${cfg.description}</div></div>
    </div>${h5}${rows}</div>`;
}

function buildRow(q, type, idx) {
  if (type === 'likert5') {
    const hints = ['Sangat Tidak Setuju', 'Tidak Setuju', 'Netral', 'Setuju', 'Sangat Setuju'];
    return `
    <div class="form-row form-row--likert">
      <div class="form-label" id="q-label-${q.id}">${idx+1}. ${q.text}</div>
      <div class="likert-btn-group" role="radiogroup" aria-labelledby="q-label-${q.id}">
        ${[1,2,3,4,5].map(v => {
          const hint = hints[v - 1];
          return `
          <label class="score-pill" title="Skor ${v}: ${hint}">
            <input type="radio" name="${q.id}" value="${v}" data-option-label="${v} (${hint})" aria-label="Skor ${v}: ${hint}">
            <span class="score-pill-face">${v}</span>
          </label>`;
        }).join('')}
      </div>
    </div>`;
  }
  if (type === 'radio3') return `
    <div class="form-row form-row--choice">
      <div class="form-label form-label--choice" id="q-label-${q.id}">${idx+1}. ${q.text}</div>
      <div class="choice-card-group" role="radiogroup" aria-labelledby="q-label-${q.id}">
        ${q.options.map((opt, vi) => {
          const val = vi + 1;
          const parts = String(opt).split('=');
          const numText = parts.length > 1 ? parts[0].trim() : String(val);
          const labelText = parts.length > 1 ? parts.slice(1).join('=').trim() : String(opt);
          return `
          <label class="choice-card">
            <input type="radio" name="${q.id}" value="${val}" data-option-label="${escapeFormHTML(opt)}">
            <span class="choice-card-face">
              <span class="choice-card-num">${escapeFormHTML(numText)}</span>
              <span class="choice-card-text">${escapeFormHTML(labelText)}</span>
              <svg class="choice-card-check" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
            </span>
          </label>`;
        }).join('')}
      </div>
    </div>`;
  return '';
}

// ── Live Calculation ───────────────────────────────────────────
function updateLiveCalc() {
  const groups = getActiveGroups();
  const weights = { INS: 0.20, OPS: 0.15, ECT: 0.15, OV: 0.18, LDI: 0.17, WEQ: 0.15 };
  let totalNorm = 0, totalWeight = 0;
  groups.forEach(g => {
    const ve = document.getElementById(`calc-${g.key}`);
    const be = document.getElementById(`bar-${g.key}`);
    if (!ve || !be) return;
    const vals = g.questions.map(q => {
      const el = document.querySelector(`input[name="${q.id}"]:checked`);
      return el ? parseFloat(el.value) : null;
    }).filter(v => v !== null);
    if (!vals.length) { ve.textContent='--'; be.style.width='0%'; return; }
    const avg = Math.round((vals.reduce((a,b)=>a+b,0)/vals.length)*10000)/10000;
    const normScore = Math.round((avg/g.maxVal)*10000)/10000;
    const pct = Math.round(normScore*100);
    ve.textContent = avg.toFixed(2);
    const col = pct>=80?'#10B981':pct>=60?'#F59E0B':pct>=40?'#EF4444':'#B91C1C';
    ve.style.color = col; be.style.width=pct+'%'; be.style.background=col;
    totalNorm += normScore*weights[g.key];
    totalWeight += weights[g.key];
  });

  const ae = document.getElementById('calc-avg');
  const ce = document.getElementById('health-cat');
  const se = document.getElementById('health-sub');
  if (!totalWeight) {
    if(ae) { ae.textContent='--'; ae.style.color='var(--nusa-accent-deep, #0051D5)'; }
    if(ce){ce.textContent='--';ce.style.color='var(--mute)';}
    if(se) se.textContent='Pratinjau belum disimpan. Jawab pertanyaan untuk melihat skor.';
    return;
  }

  const norm = Math.round((totalNorm/totalWeight)*10000)/10000;
  const disp = (Math.round(norm*5*100)/100).toFixed(2);
  let cat='KURANG SEHAT', catCol='#B91C1C';
  if(norm>=0.80){cat='SANGAT SEHAT';catCol='#10B981';}
  else if(norm>=0.60){cat='SEHAT';catCol='#F59E0B';}
  else if(norm>=0.40){cat='CUKUP SEHAT';catCol='#EF4444';}
  if (ae) { ae.textContent = disp; ae.style.color = catCol; }
  if(ce){ce.textContent=cat;ce.style.color=catCol;}
  if(se) se.textContent=`Pratinjau belum disimpan: ${disp} / 5.0 (berdasarkan jawaban terisi)`;
}

// ── Collect all answers ────────────────────────────────────────
function collectAnswers() {
  const out = {};
  getActiveGroups().forEach(g => {
    g.questions.forEach(q => {
      const el = document.querySelector(`input[name="${q.id}"]:checked`);
      if (el) out[q.id] = parseInt(el.value);
    });
  });
  return out;
}

// ── Count unanswered ───────────────────────────────────────────
function countUnanswered() {
  let count = 0;
  getActiveGroups().forEach(g => {
    g.questions.forEach(q => {
      const el = document.querySelector(`input[name="${q.id}"]:checked`);
      if (!el) count++;
    });
  });
  return count;
}

// ── Format duration ────────────────────────────────────────────
function formatDuration(ms) {
  const s = Math.floor(ms/1000);
  if (s < 60) return `${s} detik`;
  const m = Math.floor(s/60), rem = s%60;
  return rem > 0 ? `${m} menit ${rem} detik` : `${m} menit`;
}

// ── Helpers for form state, preview & role copy ────────────────
function escapeFormHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, m => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]
  ));
}

function setSubmissionCompleteLayout(isComplete) {
  const grid = document.getElementById('formGridWrap');
  const side = document.getElementById('formSidePanel');
  if (side) side.style.display = isComplete ? 'none' : '';
  if (grid) grid.style.gridTemplateColumns = isComplete ? '1fr' : '';
}

function applyRoleTexts(period) {
  const role = getCurrentRole();
  const subEl = document.getElementById('formSubtitle');
  const catLbl = document.getElementById('healthCatLabel');
  const periodSuffix = period?.period_name ? ` (Periode: ${period.period_name})` : '';
  if (subEl) {
    subEl.textContent = role === 'owner'
      ? `Penilaian Pemilik Usaha: Sumber Daya, Inovasi & Operasional, serta Eksternal${periodSuffix}.`
      : `Penilaian Pegawai: Budaya, Kepemimpinan, dan Proses. Skor akhir usaha dihitung gabungan bersama Pemilik${periodSuffix}.`;
  }
  if (catLbl) {
    catLbl.textContent = 'KATEGORI SEMENTARA';
  }
}

function openPreviewModal() {
  const body = document.getElementById('previewModalBody');
  if (!body) return;
  const groups = getActiveGroups();
  let html = '';
  let answeredCount = 0;
  let totalCount = 0;

  groups.forEach(g => {
    html += `<div style="margin-bottom:16px;padding-bottom:12px;border-bottom:1px solid var(--nusa-border, #E2E8F0)">
      <div style="font-size:13px;font-weight:800;color:var(--nusa-accent-deep, #0051D5);margin-bottom:8px">${escapeFormHTML(g.label)}</div>`;
    g.questions.forEach(q => {
      totalCount++;
      const checked = document.querySelector(`input[name="${q.id}"]:checked`);
      if (checked) answeredCount++;
      const labelText = checked ? (checked.dataset.optionLabel || checked.closest('label')?.innerText?.trim() || checked.value) : null;
      html += `<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;padding:6px 0;font-size:12.5px">
        <span style="color:var(--nusa-ink, #0F172A);flex:1">${escapeFormHTML(q.text)}</span>
        <span style="font-weight:700;white-space:nowrap;color:${checked ? 'var(--nusa-emerald, #0D9488)' : 'var(--nusa-error, #DC2626)'}">${checked ? escapeFormHTML(labelText || ('Skor ' + checked.value)) : 'Belum dijawab'}</span>
      </div>`;
    });
    html += '</div>';
  });

  body.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;margin-bottom:14px;border-radius:10px;background:var(--nusa-surface-low, #F8FAFC);border:1px solid var(--nusa-border, #E2E8F0);font-size:12.5px">
    <span>Pertanyaan terjawab</span>
    <strong>${answeredCount} / ${totalCount}</strong>
  </div>` + html;

  if (typeof showModal === 'function') showModal('previewModal');
}

function renderSubmissionLoading() {
  setSubmissionCompleteLayout(true);
  const wrap = document.getElementById('formMainContent');
  if (!wrap) return;
  wrap.innerHTML = `<div class="card" style="padding:36px;text-align:center">
    <div style="font-size:15px;font-weight:700;color:var(--nusa-ink, #0F172A)">Memeriksa status pengisian periode aktif...</div>
    <div style="font-size:13px;color:var(--nusa-muted, #64748B);margin-top:6px">Menghubungkan ke database NusaMetrics.</div>
  </div>`;
}

function renderSubmissionStatusError(message) {
  setSubmissionCompleteLayout(true);
  const wrap = document.getElementById('formMainContent');
  if (!wrap) return;
  wrap.innerHTML = `<div class="card" style="padding:32px;text-align:center">
    <div style="font-size:16px;font-weight:800;color:var(--nusa-error, #DC2626);margin-bottom:8px">Gagal Memuat Formulir</div>
    <p style="font-size:13px;color:var(--nusa-ink-soft, #475569);margin-bottom:16px">${escapeFormHTML(message)}</p>
    <button type="button" class="btn-primary" onclick="checkSubmissionAndBuildForm()">Coba Lagi</button>
  </div>`;
}

function renderSubmissionComplete(submission, period) {
  setSubmissionCompleteLayout(true);
  const wrap = document.getElementById('formMainContent');
  if (!wrap) return;
  const user = (typeof AppState !== 'undefined' && AppState.currentUser) ? AppState.currentUser : {};
  const roleLabel = user.role === 'owner' ? 'Pemilik Usaha (Owner)' : (user.role === 'employee' ? 'Pegawai' : '-');
  const submittedAt = submission?.submitted_at
    ? new Date(String(submission.submitted_at).replace(' ', 'T')).toLocaleString('id-ID', { dateStyle: 'long', timeStyle: 'short' })
    : 'Baru saja';

  wrap.innerHTML = `<div class="card" style="padding:32px;border:1px solid var(--nusa-accent-line, var(--nusa-border, #E2E8F0));border-radius:18px;max-width:760px">
    <div style="display:flex;align-items:center;gap:14px;margin-bottom:20px">
      <div style="width:48px;height:48px;border-radius:14px;background:var(--nusa-accent-soft, #F0FDFA);border:1px solid var(--nusa-accent-line, #CCFBF1);color:var(--nusa-accent-deep, #0D9488);display:grid;place-items:center;flex-shrink:0">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
      </div>
      <div>
        <span style="display:inline-block;padding:3px 10px;border-radius:999px;background:var(--nusa-accent-soft, #EFF6FF);color:var(--nusa-accent-deep, #0051D5);border:1px solid var(--nusa-accent-line, #BFDBFE);font-size:11px;font-weight:700;margin-bottom:4px">PERIODE AKTIF SELESAI DIISI</span>
        <h2 style="margin:0;font-size:21px;font-weight:800;color:var(--nusa-ink, #0F172A)">Evaluasi Berhasil Dikirim</h2>
      </div>
    </div>
    <p style="font-size:14px;color:var(--nusa-ink-soft, #475569);line-height:1.65;margin:0 0 20px">
      Akun Anda sudah mengirimkan penilaian untuk periode <strong>${escapeFormHTML(period?.period_name || 'Saat Ini')}</strong>. Hasil gabungan diperbarui otomatis di dashboard setelah Pemilik dan Pegawai mengisi pada periode ini.
    </p>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin-bottom:22px">
      <div style="padding:14px;border-radius:12px;background:var(--nusa-surface-low, #F8FAFC);border:1px solid var(--nusa-border, #E2E8F0)">
        <div style="font-size:10.5px;font-weight:700;color:var(--nusa-muted, #64748B)">ID SUBMISSION</div>
        <div style="font-size:16px;font-weight:800;color:var(--nusa-ink, #0F172A);margin-top:4px">#${escapeFormHTML(submission?.id ?? '-')}</div>
      </div>
      <div style="padding:14px;border-radius:12px;background:var(--nusa-surface-low, #F8FAFC);border:1px solid var(--nusa-border, #E2E8F0)">
        <div style="font-size:10.5px;font-weight:700;color:var(--nusa-muted, #64748B)">TANGGAL PENGIRIMAN</div>
        <div style="font-size:13.5px;font-weight:700;color:var(--nusa-ink, #0F172A);margin-top:4px">${escapeFormHTML(submittedAt)}</div>
      </div>
      <div style="padding:14px;border-radius:12px;background:var(--nusa-surface-low, #F8FAFC);border:1px solid var(--nusa-border, #E2E8F0)">
        <div style="font-size:10.5px;font-weight:700;color:var(--nusa-muted, #64748B)">PERAN AKUN</div>
        <div style="font-size:13.5px;font-weight:700;color:var(--nusa-ink, #0F172A);margin-top:4px">${escapeFormHTML(roleLabel)}</div>
      </div>
      <div style="padding:14px;border-radius:12px;background:var(--nusa-surface-low, #F8FAFC);border:1px solid var(--nusa-border, #E2E8F0)">
        <div style="font-size:10.5px;font-weight:700;color:var(--nusa-muted, #64748B)">UNIT USAHA</div>
        <div style="font-size:13.5px;font-weight:700;color:var(--nusa-ink, #0F172A);margin-top:4px">${escapeFormHTML(user.umkm_name || '-')}</div>
      </div>
    </div>
    <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center">
      <button type="button" class="btn-primary" onclick="navigate('home')">Lihat Dashboard</button>
      <button type="button" class="btn-secondary" onclick="navigate('umkmsummary')">Lihat Ringkasan UMKM</button>
      <button type="button" class="btn-secondary" id="btnResendEvalEmail" onclick="resendLastEvaluationEmail(this)">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>
        Kirim Email Penilaian Terakhir
      </button>
    </div>
    <div id="resendEmailStatus" role="status" aria-live="polite" style="display:none;margin-top:12px;padding:10px 14px;border-radius:10px;font-size:13px;font-weight:600"></div>
  </div>`;
}

async function resendLastEvaluationEmail(btn) {
  if (typeof FormAPI?.resendEmail !== 'function') return;
  const statusEl = document.getElementById('resendEmailStatus');
  const mailIcon = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>';
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Mengirim email...';
  }
  if (statusEl) statusEl.style.display = 'none';

  try {
    const res = await FormAPI.resendEmail();
    if (!res.ok) {
      const msg = res.message || 'Gagal mengirim email penilaian terakhir.';
      if (typeof showToast === 'function') showToast(msg, 'error');
      if (statusEl) {
        statusEl.style.display = 'block';
        statusEl.style.background = '#FEF2F2';
        statusEl.style.border = '1px solid #FECACA';
        statusEl.style.color = '#B91C1C';
        statusEl.textContent = msg;
      }
      return;
    }
    const targetEmail = res.data?.email || '';
    const msg = res.message || `Laporan penilaian terakhir berhasil dikirim ke ${targetEmail}.`;
    if (typeof showToast === 'function') showToast(msg, 'success');
    if (statusEl) {
      statusEl.style.display = 'block';
      statusEl.style.background = 'var(--nusa-accent-soft, #ECFDF5)';
      statusEl.style.border = '1px solid var(--nusa-accent-line, #A7F3D0)';
      statusEl.style.color = 'var(--nusa-accent-deep, #047857)';
      statusEl.textContent = res.data?.is_preliminary
        ? `${msg} (Berisi skor sementara penilaian terakhir Anda.)`
        : msg;
    }
  } catch {
    const errMsg = 'Tidak dapat terhubung ke server untuk mengirim email.';
    if (typeof showToast === 'function') showToast(errMsg, 'error');
    if (statusEl) {
      statusEl.style.display = 'block';
      statusEl.style.background = '#FEF2F2';
      statusEl.style.border = '1px solid #FECACA';
      statusEl.style.color = '#B91C1C';
      statusEl.textContent = errMsg;
    }
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = `${mailIcon} Kirim Email Penilaian Terakhir`;
    }
  }
}

async function checkSubmissionAndBuildForm() {
  renderSubmissionLoading();
  try {
    if (typeof FormAPI?.getStatus === 'function') {
      const res = await FormAPI.getStatus();
      if (!res.ok) {
        renderSubmissionStatusError(res.message || 'Gagal memeriksa status pengisian.');
        return;
      }
      if (res.data?.has_submitted) {
        renderSubmissionComplete(res.data.submission, res.data.period);
        return;
      }
      setSubmissionCompleteLayout(false);
      applyRoleTexts(res.data?.period || null);
      resetAndBuildForm();
      return;
    }
    setSubmissionCompleteLayout(false);
    applyRoleTexts(null);
    resetAndBuildForm();
  } catch (err) {
    renderSubmissionStatusError('Tidak dapat terhubung ke server. Pastikan XAMPP aktif.');
  }
}

// ── Save evaluasi -> send to backend ───────────────────────────
async function saveEvaluasi() {
  const unanswered = countUnanswered();
  if (unanswered > 0) {
    showToast(`Masih ada ${unanswered} pertanyaan belum dijawab.`, 'error');
    return;
  }

  const btn = document.getElementById('btnSaveEval');
  const saveIcon = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>';
  if (btn) { btn.disabled = true; btn.textContent = 'Menyimpan...'; }

  const answers = collectAnswers();
  const elapsed = _formStartTime ? Date.now() - _formStartTime : 0;

  try {
    const res = await FormAPI.submit(answers);
    if (btn) { btn.disabled = false; btn.innerHTML = saveIcon + ' Simpan Evaluasi'; }

    if (!res.ok) {
      let errMsg = res.message || 'Gagal menyimpan.';
      if (res.data?.errors?.length) {
        const factorErrors = res.data.errors.filter(e => e.factor);
        if (factorErrors.length) {
          errMsg = `${factorErrors.length} pertanyaan tidak valid: ` +
            factorErrors.slice(0, 3).map(e => e.message).join('; ');
        }
      }
      showToast(errMsg, 'error');
      return;
    }

    const evalRes = res.data?.evaluation_result;
    const compRes = res.data?.composite;
    if (typeof AppState !== 'undefined') {
      const scoreOn5 = evalRes?.score_on_5 ?? compRes?.scoreOn5 ?? null;
      const category = evalRes?.health_category ?? compRes?.category ?? null;
      if (category || scoreOn5 !== null) {
        AppState.lastSubmittedHealth = { score_on_5: scoreOn5, health_category: category };
      }
    }
    if (typeof applyCategoryTheme === 'function') applyCategoryTheme();
    if (typeof loadMySummary === 'function') await loadMySummary(true);
    if (typeof applyCategoryTheme === 'function') applyCategoryTheme();
    if (typeof renderHomeSummary === 'function') renderHomeSummary();
    if (typeof loadUmkmData === 'function') await loadUmkmData();
    if (typeof loadLeaderboardData === 'function') await loadLeaderboardData(true);
    if (typeof loadNotifications === 'function') await loadNotifications({ force: true });
    if (typeof refreshAllCharts === 'function') await refreshAllCharts();

    showFeedbackPopup(res.data, elapsed);
    _formStartTime = null;
    checkSubmissionAndBuildForm();
  } catch (e) {
    if (btn) { btn.disabled = false; btn.innerHTML = saveIcon + ' Simpan Evaluasi'; }
    showToast('Tidak dapat terhubung ke server. Pastikan XAMPP aktif.', 'error');
  }
}

// ── Feedback popup (NusaMetrics Radial Gauge) ──────────────────
function showFeedbackPopup(data, elapsed) {
  const existing = document.getElementById('feedbackPopup');
  if (existing) existing.remove();

  const composite = data.composite || {};
  const scores = data.scores || {};
  const duration = formatDuration(elapsed);
  const labels = { INS: 'Sumber Daya', OPS: 'Inovasi & Operasional', ECT: 'Eksternal', OV: 'Budaya', LDI: 'Kepemimpinan', WEQ: 'Proses' };

  const validEntries = Object.entries(scores).filter(([, s]) => s?.normScore != null && s.scoreOn5 != null);
  const sorted = validEntries.slice().sort((a, b) => Number(b[1].scoreOn5) - Number(a[1].scoreOn5));
  const strongest = sorted[0];
  const weakest = sorted[sorted.length - 1];

  const scoreVal = Number(composite.scoreOn5 ?? 0);
  const isPublished = data.evaluation_status === 'published';
  const catColor = typeof getCategoryColor === 'function'
    ? getCategoryColor(composite.category, scoreVal)
    : (scoreVal >= 4.0 ? '#10B981' : scoreVal >= 3.0 ? '#F59E0B' : scoreVal >= 2.0 ? '#EF4444' : '#B91C1C');
  const radius = 44;
  const circ = 2 * Math.PI * radius;
  const pctScore = Math.max(0, Math.min(1, scoreVal / 5));
  const dashOffset = (circ * (1 - pctScore)).toFixed(2);

  const factorRows = validEntries.map(([k, s]) => {
    const pct = Math.round((s.normScore || 0) * 100);
    const barColor = typeof scoreColor === 'function'
      ? scoreColor(Number(s.scoreOn5))
      : (s.scoreOn5 >= 4.0 ? '#10B981' : s.scoreOn5 >= 3.0 ? '#F59E0B' : s.scoreOn5 >= 2.0 ? '#EF4444' : '#B91C1C');
    return `
      <div style="margin-bottom:10px">
        <div style="display:flex;justify-content:space-between;margin-bottom:4px">
          <span style="font-size:12.5px;font-weight:600;color:#0F172A">${labels[k] || k}</span>
          <span style="font-size:12.5px;font-weight:800;color:${barColor}">${Number(s.scoreOn5).toFixed(2)} / 5.0</span>
        </div>
        <div style="height:7px;background:#F1F5F9;border-radius:99px;overflow:hidden">
          <div class="nusa-popup-bar" data-target="${pct}" style="height:100%;width:0;background:${barColor};border-radius:99px;transition:width .7s ease"></div>
        </div>
      </div>`;
  }).join('');

  const popup = document.createElement('div');
  popup.id = 'feedbackPopup';
  popup.setAttribute('role', 'dialog');
  popup.setAttribute('aria-modal', 'true');
  popup.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,0.58);z-index:650;display:flex;align-items:center;justify-content:center;padding:20px;backdrop-filter:blur(4px);animation:fadeIn .2s ease';
  popup.innerHTML = `
    <div style="background:#FFFFFF;color:#0F172A;border:1px solid #E2E8F0;border-radius:20px;padding:28px;max-width:500px;width:100%;box-shadow:0 24px 60px rgba(15,23,42,0.22);max-height:92vh;overflow-y:auto">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:18px">
        <div>
          <span style="display:inline-block;padding:4px 10px;border-radius:999px;background:#EFF6FF;color:#0051D5;font-size:11px;font-weight:700;margin-bottom:6px">
            ${isPublished ? 'SKOR GABUNGAN TERSEDIA' : 'MENUNGGU PERAN LAIN'}
          </span>
          <h2 style="font-size:21px;font-weight:800;color:#0F172A;margin:0">Evaluasi Berhasil Disimpan</h2>
        </div>
        <button type="button" aria-label="Tutup popup" id="closeFeedbackBtn" style="width:36px;height:36px;border-radius:10px;border:1px solid #E2E8F0;background:#F8FAFC;color:#475569;font-size:18px;cursor:pointer">&times;</button>
      </div>

      <div style="display:flex;align-items:center;gap:20px;padding:18px;border-radius:16px;background:#F8FAFC;border:1px solid #E2E8F0;margin-bottom:18px">
        <svg width="110" height="110" viewBox="0 0 110 110" style="flex-shrink:0">
          <circle cx="55" cy="55" r="${radius}" fill="none" stroke="#E2E8F0" stroke-width="10"/>
          <circle id="nusaGaugeCircle" cx="55" cy="55" r="${radius}" fill="none" stroke="${catColor}" stroke-width="10" stroke-linecap="round"
            stroke-dasharray="${circ.toFixed(2)}" stroke-dashoffset="${circ.toFixed(2)}" transform="rotate(-90 55 55)" style="transition:stroke-dashoffset .85s ease"/>
          <text x="55" y="53" text-anchor="middle" font-size="22" font-weight="800" fill="#0F172A">${composite.scoreOn5 ?? '--'}</text>
          <text x="55" y="70" text-anchor="middle" font-size="11" font-weight="600" fill="#64748B">dari 5.0</text>
        </svg>
        <div style="flex:1;min-width:0">
          <div style="font-size:11px;font-weight:700;color:#64748B;letter-spacing:.6px">KATEGORI SEMENTARA</div>
          <div style="font-size:18px;font-weight:800;color:${catColor};margin:4px 0 8px">${escapeFormHTML(composite.category || '--')}</div>
          <div style="font-size:12px;color:#475569">Waktu pengerjaan: <strong>${escapeFormHTML(duration)}</strong></div>
          <div style="font-size:11.5px;color:#64748B;margin-top:2px">Submission #${escapeFormHTML(data.submission_id || '--')}</div>
        </div>
      </div>

      ${strongest && weakest ? `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:16px">
        <div style="padding:11px 12px;border-radius:12px;background:#F0FDFA;border:1px solid #CCFBF1">
          <div style="font-size:10px;font-weight:800;color:#0D9488">TERKUAT</div>
          <div style="font-size:13px;font-weight:700;color:#0F172A;margin-top:2px">${labels[strongest[0]] || strongest[0]}</div>
          <div style="font-size:12px;color:#0D9488;font-weight:700">${Number(strongest[1].scoreOn5).toFixed(2)} / 5.0</div>
        </div>
        <div style="padding:11px 12px;border-radius:12px;background:#FEF2F2;border:1px solid #FECACA">
          <div style="font-size:10px;font-weight:800;color:#DC2626">PERLU PERHATIAN</div>
          <div style="font-size:13px;font-weight:700;color:#0F172A;margin-top:2px">${labels[weakest[0]] || weakest[0]}</div>
          <div style="font-size:12px;color:#DC2626;font-weight:700">${Number(weakest[1].scoreOn5).toFixed(2)} / 5.0</div>
        </div>
      </div>` : ''}

      <div style="margin-bottom:16px">${factorRows}</div>

      ${data.warnings?.length ? `<div style="background:#FEF3C7;border:1px solid #FDE68A;border-radius:10px;padding:10px 12px;margin-bottom:14px;font-size:12px;color:#92400E"><strong>Catatan:</strong> ${escapeFormHTML(data.warnings[0]?.message || '')}</div>` : ''}

      <div style="display:flex;gap:10px">
        <button type="button" id="gotoDashPopupBtn" class="btn-primary" style="flex:1;justify-content:center">Lihat Dashboard</button>
        <button type="button" id="dismissPopupBtn" class="btn-secondary">Tutup</button>
      </div>
    </div>`;

  document.body.appendChild(popup);

  const closePopup = () => {
    document.removeEventListener('keydown', onEsc);
    popup.remove();
  };
  const onEsc = e => { if (e.key === 'Escape') closePopup(); };
  document.addEventListener('keydown', onEsc);
  popup.addEventListener('click', e => { if (e.target === popup) closePopup(); });
  document.getElementById('closeFeedbackBtn')?.addEventListener('click', closePopup);
  document.getElementById('dismissPopupBtn')?.addEventListener('click', closePopup);
  document.getElementById('gotoDashPopupBtn')?.addEventListener('click', () => {
    closePopup();
    if (typeof navigate === 'function') navigate('home');
  });

  requestAnimationFrame(() => {
    const circle = document.getElementById('nusaGaugeCircle');
    if (circle) circle.style.strokeDashoffset = dashOffset;
    popup.querySelectorAll('.nusa-popup-bar').forEach(bar => {
      bar.style.width = (bar.dataset.target || '0') + '%';
    });
  });
}

// ── Reset & rebuild form ───────────────────────────────────────
function resetAndBuildForm() {
  _formStartTime = null;
  buildCalcRows();
  buildFormSections();
  updateLiveCalc();
}