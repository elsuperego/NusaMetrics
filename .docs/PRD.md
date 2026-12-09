# PRD.md — Spesifikasi Produk, Pemetaan UCD & Alur Pengguna NusaMetrics

## 1. Identitas & Tujuan Produk

- **Nama Aplikasi:** **NusaMetrics** (Platform Penilaian Kesehatan Organisasi UMKM & Konsultan Bisnis Berbasis AI).
- **Kemurnian Brand:** Gunakan **NusaMetrics** secara konsisten di seluruh antarmuka (UI), laporan email, dan dokumentasi. Dilarang memunculkan nama lama (_StatUMKM_, _SISEHAT_) di mana pun.
- **Target Pengguna (_Context of Use_):**
  1. **Pemilik / Pengelola UMKM (_Owner_):** Termasuk pelaku usaha berusia lanjut (orang tua) yang membutuhkan tampilan terang kontras tinggi, bahasa sehari-hari yang mudah dipahami, dan rekomendasi perbaikan praktis.
  2. **Karyawan UMKM (_Pegawai_):** Mengisi penilaian kondisi kerja harian melalui kode undangan atau _Magic Link_ dari pemilik usaha.
  3. **Analis & Pendamping UMKM:** Memantau data agregat 428 responden, menganalisis distribusi statistik (_Box Plot_ & _Outlier_), kesenjangan antar-faktor (_Gap Analysis_), serta mengekspor laporan CSV.

---

## 2. Pemetaan Siklus UCD (ISO 9241-210) ke Pipeline Data

Aplikasi dirancang mengikuti 5 tahap operasional UCD yang dipetakan ke 6 komponen pipeline data:

1. **PLAN (Perencanaan & Sumber Data):** Mengatasi pengelolaan manual 428 responden UMKM di Excel yang memakan waktu 2–3 hari dan rawan salah hitung dengan menetapkan 6 faktor kesehatan organisasi (skor 1–5 per faktor, total 6–30).
2. **RESEARCH (Kebutuhan Pengguna & Cara Data Masuk / _Ingestion_):**
   - Pengisian kuesioner membutuhkan hasil instan di layar $\rightarrow$ menggunakan **Webhook Trigger** (_real-time_, target _response time_ `< 500 ms`).
   - Pemantauan berkala dan ringkasan periodik tidak ditunggu langsung di layar $\rightarrow$ menggunakan **Schedule Trigger** (_cron_ tiap 10 menit / harian).
3. **DESIGN (Arsitektur, Pemrosesan & Penyimpanan):**
   - Front End (`HTML5/CSS3/Vanilla JS + Chart.js`) terhubung ke **n8n** dan **PostgreSQL** (`sektor`, `umkm`, `users`, `invites`, `survei`, `prediksi_log`) yang berjalan di atas **Docker Compose**.
   - Antarmuka menggunakan sistem desain terang ramah lansia (`DESIGN.md`: `Plus Jakarta Sans` minimal `16px`, `JetBrains Mono` untuk angka, tombol minimal tinggi `48px`).
4. **ADAPT (Penyempurnaan Iteratif):**
   - Mengganti input angka manual yang membingungkan menjadi **tombol pilihan skala besar `1–5` (`48px`)** pada kuesioner pengguna (sementara _slider_ & tombol preset uji batas dipisahkan ke tab khusus _Lab Simulasi n8n_).
   - Menyederhanakan istilah teknis/klinis menjadi bahasa bisnis sehari-hari yang mudah dicerna pemilik UMKM.
5. **MEASURE (Pemantauan & Evaluasi Kebergunaan):**
   - Mengukur kecepatan respons webhook (`< 500 ms`), kelulusan 100% pada **7 skenario uji nilai batas**, pelacakan _Execution Log_ n8n, serta evaluasi kepuasan pengguna menggunakan kuesioner **SUS (_System Usability Scale_, target skor $\ge 80$)**.

---

## 3. Alur Autentikasi & Undangan Tim (`Owner` vs `Pegawai`)

Halaman autentikasi menggunakan tata letak dua kolom (_split screen_): panel kiri menampilkan ringkasan manfaat NusaMetrics, panel kanan menampilkan kartu formulir putih bersih.

- **Registrasi & Login Owner:**
  - Input: Nama UMKM, Sektor Usaha (_Kuliner, Fashion, Kriya, Jasa, Perdagangan_), Kota/Lokasi, Email Bisnis, dan Kata Sandi (min. 8 karakter).
  - Sistem otomatis memberikan ID database berurutan mulai dari `UMKM429+` (melanjutkan 428 responden baseline `UMKM001`–`UMKM428`).
- **Sistem Kode Undangan Acak (`NUSA-XXXXX`) & Magic Link:**
  - Di halaman **Profil & Undang Tim**, _Owner_ dapat membuat kode undangan acak berbatas waktu (`NUSA-XXXXX`, contoh: `NUSA-84X9K`) dengan pilihan masa berlaku (`24 Jam`, `7 Hari`, atau `30 Hari`).
  - Sistem otomatis menghasilkan **Magic Link** (`app.html?invite=NUSA-XXXXX#register`) serta opsi kirim undangan via email.
  - Saat pegawai membuka _Magic Link_, halaman otomatis pindah ke tab **Pegawai**, mengisi kode undangan, memeriksa apakah kode masih aktif atau sudah kedaluwarsa secara _real-time_, dan menautkan pegawai ke usaha milik _Owner_.

---

## 4. Spesifikasi Lengkap 8 Modul Dashboard Analitik

Aplikasi utama (`app.html`) memiliki _sidebar_ kiri tetap (`250px`) yang berpindah antar-modul secara instan tanpa _reload_:

1. **Modul 1 — Ringkasan Usaha (`#home`):**
   - **4 Kartu KPI Atas:** Total Responden UMKM (`428+`), Persentase Kategori Sehat & Sangat Sehat, Skor Tertinggi, dan Skor Terendah.
   - **2 Visualisasi Utama (Chart.js):** Grafik Donut sebaran 4 kategori kesehatan dan Grafik Batang rata-rata 6 faktor kesehatan.
   - **Kartu Ringkasan Eksekutif:** Menyoroti faktor terlemah usaha saat ini disertai tombol `"Lihat Rekomendasi"` dan `"Kirim Laporan ke Gmail"`.
2. **Modul 2 — Profil 6 Faktor (`#factor-profile`):**
   - Grafik Radar (_Spider Analysis_) 6 sumbu dalam wadah persegi simetris.
   - 6 kartu detail faktor (_Sumber Daya, Kepemimpinan, Lingkungan Kerja, Nilai Organisasi, Stabilitas, Kinerja_) berisi skor rata-rata (`1.00–5.00`), standar deviasi populasi, dan label status (_Optimal, Baik, Perlu Perhatian, Rendah_).
3. **Modul 3 — Distribusi Skor, Box-and-Whisker & Outlier (`#distribution`):**
   - Histogram frekuensi sebaran skor total responden beserta indikator rata-rata ($\mu$).
   - Ringkasan statistik **Box-and-Whisker**: Kuartil 1 ($Q_1$), Median ($Q_2$), Kuartil 3 ($Q_3$), dan rentang antarkuartil ($\text{IQR} = Q_3 - Q_1$).
   - Tabel daftar **Data Outlier** ($|Z\text{-Score}| > 2.5$) beserta tombol **"Ekspor Outlier (CSV)"**.
4. **Modul 4 — Perbandingan Data & Gap Analysis (`#comparison`):**
   - 6 bar perbandingan horizontal antar-faktor dengan kode warna status dan tombol **"Ekspor Data (CSV)"**.
   - Panel analisis kanan berisi kartu **Skor Tertinggi**, **Skor Terendah**, **Analisis Kesenjangan (_Gap Analysis_)** (selisih nilai dan persentase disparitas), serta kartu **Distribusi Per Sektor**.
5. **Modul 5 — Direktori Data 428 UMKM & Rekomendasi (`#data`):**
   - Tabel lengkap 428 responden (`UMKM001`–`UMKM428` ditambah data baru) dengan kolom: `ID UMKM`, `Nama UMKM`, `Lokasi`, `Sektor`, `Omzet/Bulan`, `Skor Kesehatan`, `Faktor Terendah`, dan `Rekomendasi Tindakan`.
   - Dilengkapi pencarian _real-time_, filter sektor & kategori kesehatan, paginasi halaman, ringkasan agregat filter aktif, dan tombol **"+ Tambah Data"**.
6. **Modul 6 — Cek Kesehatan Usaha & Lab Simulasi n8n (`#form-data`):**
   - **Sub-tab 1 — Kuesioner Penilaian (Owner / Pegawai):** 6 kartu pertanyaan jelas untuk ke-6 faktor dengan tombol pilihan skala besar `1–5` (`48px`), didampingi kartu kanan _sticky_ **Hasil Skor Langsung (Live Calculation)** dan tombol `"Simpan & Kirim Laporan ke Gmail"`.
   - **Sub-tab 2 — Lab Simulasi Webhook n8n (Demo Uji Batas):** Dilengkapi 6 _slider_ input, **7 tombol preset Pengujian Nilai Batas** (`12`, `13`, `18`, `19`, `24`, `25`, dan error `400`), serta panel respons JSON _real-time_.
7. **Modul 7 — Profil & Undang Tim (`#profil`):**
   - Menampilkan profil UMKM (`id_umkm`, nama usaha, sektor, kota, email), generator kode undangan acak `NUSA-XXXXX`, tombol salin _Magic Link_, form kirim undangan email pegawai, dan tabel riwayat undangan.
8. **Modul 8 — Pusat Bantuan (`#help`) & Widget Chatbot AI (`js/chatbot.js`):**
   - Halaman panduan penggunaan aplikasi dalam bahasa sederhana, arti 4 tingkatan skor, cara membaca grafik Radar & Box-and-Whisker, serta lembar evaluasi mandiri SUS.
   - Tombol _floating chat_ di pojok kanan bawah (`"Tanya Konsultan AI NusaMetrics"`) yang memberikan saran diagnostik kontekstual berdasarkan faktor terlemah pengguna.
