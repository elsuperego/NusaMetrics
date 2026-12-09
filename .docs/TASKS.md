# TASKS.md — Peta Jalan Pengerjaan Lengkap NusaMetrics (Clean-Slate)

## Prinsip Utama Pengerjaan

- **Bangun dari Nol (100% Clean-Slate):** Folder ini adalah proyek baru. Tidak ada kode lama yang perlu di-refactor; seluruh file HTML, CSS, dan JS dibangun baru dari awal berdasarkan `.docs/DESIGN.md`, `.docs/PRD.md`, dan `.docs/SCHEMA.md`.
- **Upgrade Kualitas Visual (Tidak Kaku):** Gunakan `.docs/DESIGN.md` (_Warm Editorial Metric_) sebagai fondasi warna dan keterbacaan, namun tingkatkan tata letaknya menjadi standar SaaS analitik kelas atas (seperti Linear / Stripe / Vercel light mode): kartu _bento_ yang lega, hierarki angka yang tajam (`JetBrains Mono` `tabular-nums`), micro-interaksi halus, _empty state_ yang informatif, dan bebas dari kesan "template admin kaku".
- **Kemurnian Brand:** Gunakan nama **NusaMetrics** secara eksklusif di seluruh tampilan antarmuka (UI). Dilarang memunculkan istilah _StatUMKM_ atau _SISEHAT_ di mana pun pada tampilan pengguna.
- **Kerjakan Satu Fase per Sesi:** Selesaikan dan verifikasi seluruh _checklist_ pada fase aktif sebelum beralih ke fase berikutnya (`Fase 1` $\rightarrow$ `Fase 2` $\rightarrow$ `Fase 3`).

---

## Fase 1: Sistem Visual, Landing Page & Autentikasi

_Tujuan: Membangun sistem desain terpusat dari `.docs/DESIGN.md`, menyelaraskan halaman depan, serta membangun sistem Login & Register (Owner/Pegawai) dengan kode undangan acak dan Magic Link._

- [ ] **1.1 Sistem Desain Global (`css/style.css`)**
  - Terapkan palet mode terang kontras tinggi dari `.docs/DESIGN.md`: latar kanvas `#FAF8FF` / `#F8FAFC`, permukaan kartu `#FFFFFF` dengan batas garis tipis `1px solid #E2E8F0` dan bayangan lembut berlapis, teks utama `#131B2E` / `#0F172A`, aksen utama Royal Cobalt `#2563EB` / `#0051D5`, dan indikator sehat Emerald `#0D9488` / `#10B981`.
  - Muat font `Plus Jakarta Sans` (teks isi minimal `16px` agar nyaman dibaca pemilik UMKM berusia lanjut) dan `JetBrains Mono` (`font-variant-numeric: tabular-nums` untuk seluruh angka skor, kode ID, dan kolom tabel).
  - Terapkan tinggi minimal `48px` (`min-height: 48px`) pada seluruh tombol, kolom input, dan tombol pilihan skala, serta minimal `52px` pada baris tabel data.
  - Sediakan tombol _Light/Dark Mode Toggle_ opsional di header atas yang menyimpan preferensi ke `localStorage`.

- [ ] **1.2 Halaman Depan (`index.html`)**
  - Rapikan file `index.html` di _root_ agar 100% menggunakan nama **NusaMetrics** di seluruh teks, _badge_, judul, dan _footer_.
  - Hubungkan tombol `"Masuk"` ke `app.html#login` dan `"Mulai Cek Usaha Gratis"` ke `app.html#register`.
  - Pasang animasi _scroll-reveal_ halus (`IntersectionObserver`) pada setiap _section_.

- [ ] **1.3 Halaman Login, Register & Sistem Kode Undangan (`app.html#login`, `app.html#register`, `js/auth.js`)**
  - Bangun halaman autentikasi dua kolom (_split screen_) modern: panel kiri berisi ringkasan nilai NusaMetrics dan ilustrasi pratinjau kartu skor bersih; panel kanan berisi kartu formulir putih bersih (`max-width: 480px`).
  - **Registrasi Owner:** Membuat akun usaha baru (otomatis menetapkan ID internal `UMKM429+` agar kompatibel dengan 428 data baseline) dan menyimpan sesi aktif di `localStorage`.
  - **Generator Kode Undangan Acak (`NUSA-XXXXX`) & Magic Link:** Owner dapat membuat kode undangan acak berbatas waktu (`24 Jam`, `7 Hari`, `30 Hari`) beserta tautan instan `app.html?invite=NUSA-XXXXX#register`.
  - **Registrasi Pegawai:** Saat membuka _Magic Link_, formulir otomatis berpindah ke tab **Pegawai**, mengisi kode undangan, memeriksa status aktif/kedaluwarsa secara _real-time_, dan menautkan pegawai ke usaha milik Owner.

---

## Fase 2: Dashboard Analitik Lengkap (8 Modul Utama), Kuesioner & Chatbot AI

_Tujuan: Membangun ruang kerja dashboard baru yang jauh lebih bersih, elegan, dan ramah pengguna dengan seluruh 8 fitur analitik lengkap, kuesioner 6 faktor, lab pengujian batas, serta konsultan AI._

- [ ] **2.1 Kerangka Utama, Navigasi Sidebar & Dataset (`app.html`, `js/app.js`, `js/data.js`)**
  - Bangun _sidebar_ tetap `250px` berlatar `#FFFFFF` dengan garis batas `#E2E8F0`, ikon presisi, dan item menu tinggi `48px`:
    1. **Ringkasan Usaha** (`#home`)
    2. **Profil 6 Faktor** (`#factor-profile`)
    3. **Distribusi & Outlier** (`#distribution`)
    4. **Perbandingan & Gap** (`#comparison`)
    5. **Data 428 UMKM** (`#data`)
    6. **Cek Kesehatan Usaha** (`#form-data`)
    7. **Profil & Undang Tim** (`#profil`)
    8. **Pusat Bantuan** (`#help`)
  - Buat _top header bar_ berisi judul halaman dinamis, sapaan nama usaha, filter global sektor/kategori UMKM, tombol aksi cepat `"+ Cek Kesehatan"`, sakelar tema, dan profil pengguna.
  - Siapkan dataset lengkap 428 responden UMKM (`data_umkm.json` dengan generator deterministik cadangan di `js/data.js`) lengkap dengan kalkulasi statistik otomatis: rata-rata ($\mu$), median ($Q_2$), kuartil ($Q_1, Q_3$), IQR, standar deviasi, dan deteksi _outlier_ ($|Z| > 2.5$).

- [ ] **2.2 Modul 1: Ringkasan Usaha (`#home`)**
  - **4 Kartu KPI Atas:** (1) Total Responden UMKM (`428+`), (2) Persentase Kategori Sehat & Sangat Sehat, (3) Skor Tertinggi (`30 / 30` atau skala `5.00`), dan (4) Skor Terendah (`6 / 30` atau skala `1.27`).
  - **2 Grafik Utama (Chart.js):** Wadah berproporsi rapi (`max-height: 280px`) untuk **Grafik Donut Sebaran 4 Kategori Kesehatan** (_Sangat Sehat $\ge 25$_, _Sehat $19\text{--}24$_, _Cukup Sehat $13\text{--}18$_, _Kurang Sehat $\le 12$_) dan **Grafik Batang Performa 6 Faktor Kesehatan**.
  - **Kartu Ringkasan Eksekutif & Aksi Cepat:** Menampilkan ringkasan skor terlemah/terkuat usaha beserta tombol `"Lihat Rekomendasi"` dan `"Kirim Laporan ke Gmail"`.

- [ ] **2.3 Modul 2: Profil 6 Faktor (`#factor-profile`)**
  - **Grafik Radar 6 Faktor (_Spider Analysis_):** Wadah persegi simetris (`max-width: 320px; aspect-ratio: 1/1`) menampilkan profil ke-6 faktor resmi (_Sumber Daya, Kepemimpinan, Lingkungan Kerja, Nilai Organisasi, Stabilitas, Kinerja_).
  - **6 Kartu Detail Faktor:** Grid 2x3 berisi skor rata-rata (`x.xx / 5`), standar deviasi populasi, dan _badge_ status (_Optimal_, _Baik_, _Perlu Perhatian_, _Rendah_).
  - **Kartu Ringkasan & Konsultasi:** Menampilkan faktor terkuat vs terlemah serta tombol langsung membuka **Konsultan AI NusaMetrics**.

- [ ] **2.4 Modul 3: Distribusi Skor, Box-and-Whisker & Outlier (`#distribution`)**
  - **Histogram Frekuensi Distribusi Skor:** Grafik batang distribusi skor responden lengkap dengan indikator rata-rata ($\mu$).
  - **Ringkasan Box-and-Whisker:** Visualisasi rentang kuartil dan 4 kartu metrik statistik (**Q1**, **Q2 / Median**, **Q3**, dan **IQR Range**).
  - **Tabel Data Outlier (`|Z| > 2.5`):** Daftar responden dengan deviasi ekstrem beserta tombol **"Ekspor Outlier (CSV)"**.

- [ ] **2.5 Modul 4: Perbandingan Data & Gap Analysis (`#comparison`)**
  - **6 Bar Perbandingan Horizontal:** Skor masing-masing faktor dengan bar progres modern, indikator warna status, dan tombol **"Ekspor Data (CSV)"**.
  - **Panel Analisis Kanan:** Kartu **Skor Tertinggi**, **Skor Terendah**, dan **Analisis Kesenjangan (_Gap Analysis_)** (selisih skor tertinggi dan terendah beserta persentase disparitasnya).
  - **Kartu Distribusi Per Sektor:** Ringkasan jumlah penilaian dan rata-rata skor untuk sektor _Kuliner_, _Kriya_, _Fashion_, dan sektor lainnya.

- [ ] **2.6 Modul 5: Direktori Data 428 UMKM & Rekomendasi (`#data`)**
  - **Tabel Data Lengkap:** Kolom `ID UMKM`, `Nama UMKM`, `Lokasi`, `Sektor`, `Omzet/Bulan`, `Skor Kesehatan`, `Faktor Terendah`, dan `Rekomendasi Tindakan` dengan tinggi baris `52px`.
  - Dilengkapi kolom pencarian _real-time_, filter sektor & kategori kesehatan, paginasi rapi, kartu ringkasan filter aktif, serta tombol **"+ Tambah Data"**.

- [ ] **2.7 Modul 6: Cek Kesehatan Usaha & Lab Simulasi n8n (`#form-data`)**
  - Terbagi menjadi 2 sub-tab bersih:
    1. **Kuesioner Penilaian (Owner / Pegawai):** 6 kartu faktor bernomor (`sumber_daya`, `kepemimpinan`, `lingkungan_kerja`, `nilai_organisasi`, `stabilitas`, `kinerja`) dengan tombol pil pilihan `1–5` berukuran besar (`48px`), didampingi kartu kanan _sticky_ **Hasil Skor Langsung (Live Calculation)** dengan 4 indikator warna resmi (`>=25` `#10B981`, `19–24` `#F59E0B`, `13–18` `#EF4444`, `<=12` `#B91C1C`) dan tombol `"Simpan & Kirim Laporan ke Gmail"`.
    2. **Lab Simulasi Webhook n8n (Demo Uji Batas):** Khusus untuk pengujian teknis/demo dosen, dilengkapi **7 tombol preset Pengujian Nilai Batas** (skor `12`, `13`, `18`, `19`, `24`, `25`, dan error `400`), 6 input/slider faktor, dan panel respons JSON _real-time_.
  - Semua pengiriman mendukung `POST /webhook/predict` dan `POST /webhook/send-evaluation` dengan _fallback_ otomatis ke `localStorage` saat offline.

- [ ] **2.8 Modul 7 & 8: Profil & Undang Karyawan (`#profil`), Pusat Bantuan (`#help`) & Widget Chatbot AI (`js/chatbot.js`)**
  - **Profil Saya:** Informasi akun UMKM (`id_umkm`, nama usaha, sektor, kota), generator kode undangan acak `NUSA-XXXXX` (`24 Jam`, `7 Hari`, `30 Hari`), salin _Magic Link_, kirim undangan ke email pegawai, dan tabel riwayat undangan.
  - **Pusat Bantuan:** Panduan langkah demi langkah memakai NusaMetrics dalam bahasa sehari-hari, cara membaca grafik Radar & Box Plot, dan panduan skala penilaian.
  - **Widget Chatbot AI:** Tombol _floating chat_ di pojok kanan bawah (`"Tanya Konsultan AI NusaMetrics"`) dengan desain kartu modern sesuai `.docs/DESIGN.md`, dilengkapi respons diagnostik lokal cerdas saat offline dan siap dihubungkan ke webhook AI Agent n8n pada Fase 3.

---

## Fase 3: Back End API, Database PostgreSQL & Integrasi n8n

_Tujuan: Menghubungkan seluruh modul front-end baru ke database PostgreSQL persisten serta otomatisasi AI Agent dan laporan email Gmail._

- [ ] **3.1 Skema Database PostgreSQL & Docker (`database/init.sql`, `docker-compose.yml`)**
  - Buat tabel `sektor`, `umkm`, `users`, `invites`, dan `survei` / `prediksi_log` sesuai `.docs/SCHEMA.md`, lengkap dengan _seed_ 428 data baseline (`UMKM001`–`UMKM428`).
  - Konfigurasikan `docker-compose.yml` dan `.env.example` untuk menjalankan PostgreSQL, REST API, dan n8n secara lokal.

- [ ] **3.2 Endpoint REST API & Validasi Server**
  - Bangun endpoint autentikasi (`/api/auth/register-owner`, `/api/auth/register-employee`, `/api/auth/login`), manajemen kode undangan (`/api/invites/generate`, `/api/invites/validate/:code`), penyimpanan penilaian (`/api/assessments` dengan validasi HTTP `400` untuk nilai di luar `1–5`), dan ringkasan data (`/api/umkm`, `/api/dashboard/summary`).

- [ ] **3.3 Koneksi Webhook n8n, AI Consultant & Laporan Gmail**
  - Hubungkan URL webhook aktif dari `.env` untuk `/webhook/predict` (lolos 7 skenario _boundary test_), `/webhook/send-evaluation` (kirim laporan HTML NusaMetrics ke Gmail), `/webhook/invite-pegawai` (notifikasi undangan karyawan), dan `/webhook/ai-consultant` (konsultan AI kontekstual berdasarkan skor UMKM).
