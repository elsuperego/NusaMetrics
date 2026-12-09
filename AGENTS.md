# NusaMetrics — AGENTS.md (perbaikan)

Aturan rekayasa & vibe coding untuk proyek NusaMetrics.
Perubahan 2026-11-26: `index.html` di root adalah landing page Stitch (export HTML).
JANGAN rombak desain visual utama; cukup perbarui link/tombol aksinya.

## 1. Pembacaan Konteks Wajib
Sebelum membuat/mengubah/menghapus file apa pun, baca & silangkan:
- `.docs/DESIGN.md` — token "Warm Editorial Metric" (mode terang kontras tinggi, Plus Jakarta Sans + JetBrains Mono, sentuh min 48px).
- `.docs/PRD.md` — spesifikasi produk, alur Owner vs Pegawai, kode undangan NUSA-XXXXX, 4 tingkat klasifikasi, kriteria UCD ramah lansia.
- `.docs/SCHEMA.md` — skema PostgreSQL, 6 kolom faktor, 7 skenario uji batas, kontrak webhook n8n.
- `.docs/TASKS.md` — checklist fase: 1 Front End → 2 Dashboard & n8n Lab → 3 Back End & n8n.
- `index.html` — referensi visual hasil export Stitch; jaga keseragaman seluruh halaman.

## 2. Identitas Brand Mutlak
- Nama aplikasi: **NusaMetrics**. Dilarang menampilkan `StatUMKM` atau `SISEHAT` di UI, badge, email, atau dokumentasi.
- Target: pelaku UMKM Indonesia (termasuk lansia). Bahasa bisnis lugas, kontras tajam, tata letak lega, teks utama min 16px.

## 3. Tech Stack & Arsitektur
- Front: HTML5 semantik, CSS3 murni (custom properties, Grid/Flexbox; tanpa framework CSS eksternal), Vanilla JS modular di `js/`, Chart.js via CDN.
- Back: REST API (Node/Express atau PHP/Laravel) ke PostgreSQL (`umkm`, `users`, `invites`, `assessments`) + `docker-compose.yml` dev & shared hosting.
- Otomasi: webhook n8n `/predict`, `/send-evaluation`, `/ai-consultant` → validasi skor, konsultasi AI, laporan HTML ke Gmail.
- Tulis file utuh; larang `// TODO`, `// sisa kode sama`, atau potongan blok.

## 4. Aturan Domain & Matematika (WAJIB DIPATUHI)
1. 6 faktor int `1–5`: `sumber_daya`, `kepemimpinan`, `lingkungan_kerja`, `nilai_organisasi`, `stabilitas`, `kinerja`. (snake_case di DB & key JSON; UI pakai label Indonesia bersih.)
2. `skor_total = jumlah 6 faktor` → rentang `6–30`.
3. Klasifikasi & warna resmi:
   - `25–30` `Sangat Sehat (Best Practice)` — `#10B981` / `#0D9488`
   - `19–24` `Sehat (Perlu Perhatian)` — `#F59E0B`
   - `13–18` `Cukup Sehat (Perlu Intervensi)` — `#EF4444`
   - `6–12` `Kurang Sehat (Prioritas Intervensi)` — `#B91C1C`
4. 7 skenario uji batas (wajib lulus di Lab Demo & API):
   - `12` → Kurang Sehat · `13` → Cukup Sehat · `18` → Cukup Sehat · `19` → Sehat · `24` → Sehat · `25` → Sangat Sehat · input tak valid (`<1`/`>5`/bukan angka) → HTTP `400`.
5. Dataset baseline: 428 responden (`UMKM001`–`UMKM428`). Pendaftaran baru mulai `UMKM429`.
   Owner buat kode acak `NUSA-XXXXX` (contoh `NUSA-84X9K`) berbatas waktu `24 Jam`/`7 Hari`/`30 Hari` + Magic Link `app.html?invite=NUSA-XXXXX#register` yang auto-isi & validasi form Pegawai.

## 5. Batasan Visual & UI (DESIGN.md)
- Default terang (satu-satunya mode, kontras tinggi): latar `#FAF8FF`/`#F8FAFC`, kartu `#FFFFFF` + garis `#E2E8F0`, teks `#131B2E`/`#0F172A`, aksi Royal Blue `#0051D5`/`#2563EB`.
- Tipografi: `Plus Jakarta Sans` (400–700) untuk UI; `JetBrains Mono` (500) + `font-variant-numeric: tabular-nums` untuk skor, ID, kode undangan, tabel.
- Sentuh: tombol/input/pilihan skala `1–5` min tinggi `48px`. Slider kecil khusus halaman "Lab Simulasi n8n".
- Wadah grafik Radar & Donut: `max-width/height: 280px; aspect-ratio: 1/1` agar tidak gepeng di semua ukuran layar.

## 6. Urutan Fase (TASKS.md)
- **Fase 1 — Front End & Offline-First**: `index.html` (perbarui link saja), `app.html`, `css/style.css`, `js/data.js`, `js/auth.js`, `js/app.js`, `js/chatbot.js`. Setiap `fetch` webhook wajib `try/catch` + fallback `localStorage` & hitung/konsultasi lokal agar demo tetap jalan offline.
- **Fase 2 — Dashboard & Lab n8n**: 8 modul dashboard + kuesioner 6 faktor + lab uji batas + widget chatbot AI.
- **Fase 3 — Back End & Otomasi**: REST API, `init.sql`, seed 428 data, `docker-compose.yml`; hubungkan `.env` webhook `/predict`, `/send-evaluation`, `/ai-consultant`.
