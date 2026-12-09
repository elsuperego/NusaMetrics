# SPEC.md — Spesifikasi Lengkap Proyek NusaMetrics

## 1. Identitas Produk & Prinsip Utama

- **Nama Aplikasi:** **NusaMetrics** — platform untuk memantau kesehatan organisasi UMKM, mengolah data baseline **428 responden**, serta memberikan rekomendasi dan konsultasi bisnis berbasis AI.
- **Konsistensi Nama:** Gunakan **NusaMetrics** di seluruh tampilan antarmuka, laporan, dan dokumentasi; hindari sisa nama lama (`StatUMKM` atau `SISEHAT`) maupun gaya gelap proyek lama[cite: 6, 9, 10].
- **Pendekatan UCD (ISO 9241-210):** Dirancang untuk pemilik/pengelola UMKM (termasuk pelaku usaha senior/orang tua), karyawan (`pegawai`), serta analis/pendamping UMKM[cite: 6, 8]. Utamakan mode terang yang bersih, ukuran huruf yang nyaman dibaca, bahasa sehari-hari yang lugas, serta tombol/kontrol yang mudah ditekan.

---

## 2. Aturan Penilaian 6 Faktor, 4 Kategori Kesehatan & 7 Uji Batas

Setiap penilaian organisasi mengukur **6 faktor** dengan nilai bilangan bulat **`1` sampai `5`** per faktor, sehingga total skornya berada di rentang **`6` sampai `30` poin**[cite: 6, 8]:

1. `sumber_daya` — **Sumber Daya** (modal, legalitas/perizinan, dan dukungan kelembagaan)[cite: 6]
2. `kepemimpinan` — **Kepemimpinan** (arahan strategis, keputusan usaha, dan dukungan ke tim)[cite: 6]
3. `lingkungan_kerja` — **Lingkungan Kerja** (alur kerja harian, SOP, dan kenyamanan suasana kerja)[cite: 6]
4. `nilai_organisasi` — **Nilai Organisasi** (budaya kerja, kolaborasi, dan nilai bersama tim)[cite: 6]
5. `stabilitas` — **Stabilitas** (ketahanan arus kas, pencatatan keuangan, dan adaptasi operasional)[cite: 6]
6. `kinerja` — **Kinerja** (penjualan, pemasaran, dan daya saing pasar)[cite: 6]

_(Jika pengguna mengisi beberapa butir pertanyaan per faktor di kuesioner, sistem menghitung rata-rata per faktor lalu membulatkannya ke bilangan bulat `1–5` sebelum dikirim ke webhook/API[cite: 6].)_

**Empat Tingkatan Status Kesehatan:**

- **25 – 30 (`SANGAT_SEHAT`):** Sangat Sehat (_Best Practice_) — pertahankan performa dan jadikan praktik usaha sebagai standar acuan[cite: 6, 8].
- **19 – 24 (`SEHAT`):** Sehat (_Perlu Perhatian_) — kondisi usaha tergolong baik; tingkatkan faktor yang masih di bawah rata-rata[cite: 6, 8].
- **13 – 18 (`CUKUP_SEHAT`):** Cukup Sehat (_Perlu Intervensi_) — perlu perbaikan terarah pada 1–2 faktor sebelum memperbesar usaha[cite: 6, 8].
- **6 – 12 (`KURANG_SEHAT`):** Kurang Sehat (_Prioritas Intervensi_) — butuh perbaikan segera, evaluasi menyeluruh, dan pendampingan[cite: 6, 8].

**7 Skenario Pengujian Nilai Batas (Boundary Test):**

1. Total skor `12` (`[2, 2, 2, 2, 2, 2]`) $\rightarrow$ `KURANG_SEHAT` (HTTP `200`)[cite: 6, 8]
2. Total skor `13` (`[3, 2, 2, 2, 2, 2]`) $\rightarrow$ `CUKUP_SEHAT` (HTTP `200`)[cite: 6, 8]
3. Total skor `18` (`[3, 3, 3, 3, 3, 3]`) $\rightarrow$ `CUKUP_SEHAT` (HTTP `200`)[cite: 6, 8]
4. Total skor `19` (`[4, 3, 3, 3, 3, 3]`) $\rightarrow$ `SEHAT` (HTTP `200`)[cite: 6, 8]
5. Total skor `24` (`[4, 4, 4, 4, 4, 4]`) $\rightarrow$ `SEHAT` (HTTP `200`)[cite: 6, 8]
6. Total skor `25` (`[5, 4, 4, 4, 4, 4]`) $\rightarrow$ `SANGAT_SEHAT` (HTTP `200`)[cite: 6, 8]
7. Input tidak valid (skor di luar `1–5`, kosong, atau format `id_umkm` salah) $\rightarrow$ HTTP `400 Bad Request` (`success: false`)[cite: 6, 8].

---

## 3. Autentikasi (`Owner` & `Pegawai`), Kode `NUSA-XXXXX` & Magic Link

- **Pemilihan Peran & Mode Masuk/Daftar:** Gunakan tombol pilihan peran **Pemilik Usaha** dan **Pegawai** di atas form baik pada mode **Masuk** maupun **Daftar**, dengan tautan pindah mode tepat di atas tombol kirim form (misalnya `"Daftar sekarang"` di halaman masuk dan `"Sudah punya akun? Masuk di sini"` di halaman daftar)[cite: 6].
- **Registrasi Pemilik Usaha (`Owner`):** Mendaftarkan usaha baru dengan ID database lanjutan mulai `UMKM429+` (setelah 428 data baseline `UMKM001`–`UMKM428`)[cite: 6].
- **Kode Undangan Acak (`NUSA-XXXXX`) & Magic Link:**
  - _Owner_ dapat membuat kode undangan acak berbatas waktu (contoh: `NUSA-84X9K`) dengan pilihan masa berlaku (`24 Jam`, `7 Hari`, `30 Hari`)[cite: 6].
  - Sistem menyediakan tautan pendaftaran instan (_magic link_, misalnya `app.html?invite=NUSA-84X9K#register`) dan pengiriman undangan ke email karyawan[cite: 6].
  - Saat _Pegawai_ membuka _magic link_ atau memasukkan kode `NUSA-XXXXX`, sistem otomatis mengisi kode, mengecek apakah kode masih aktif atau sudah kedaluwarsa, dan menghubungkan akun pegawai ke usaha milik _Owner_[cite: 6].

---

## 4. Rincian Lengkap 8 Modul Dashboard & Asisten AI

Aplikasi dashboard (`app.html`) memakai navigasi _sidebar_ kiri (dengan tombol lipat/buka _sidebar_) yang berpindah antar-8 modul berikut[cite: 6, 7]:

1. **Ringkasan Usaha (`#home`):** 4 kartu KPI (Total Responden `428+`, Persentase Sehat & Sangat Sehat, Skor Tertinggi, Skor Terendah), grafik **Donut** 4 kategori kesehatan, grafik **Batang** 6 faktor, ringkasan eksekutif (termasuk faktor terlemah), dan aksi kirim laporan ke Gmail[cite: 6, 9].
2. **Profil 6 Faktor (`#factor-profile`):** Grafik **Radar** 6 faktor + 6 kartu detail faktor (skor rata-rata, simpangan baku/sebaran, label status) dan pintasan konsultasi AI[cite: 6, 7].
3. **Distribusi & Outlier (`#distribution`):** Histogram frekuensi skor beserta rata-rata ($\mu$), ringkasan **Box-and-Whisker** (`Q1`, `Q2/Median`, `Q3`, `IQR`), serta tabel **Data Outlier** (`|Z| > 2.5`) dengan tombol **Ekspor Outlier (CSV)**[cite: 6].
4. **Perbandingan & Gap (`#comparison`):** 6 bar perbandingan horizontal antar-faktor dengan tombol **Ekspor Data (CSV)**, kartu **Skor Tertinggi**, **Skor Terendah**, **Gap Analysis** (selisih & disparitas), serta ringkasan **Distribusi Per Sektor**[cite: 6, 12].
5. **Data 428 UMKM (`#data`):** Tabel direktori 428 responden + data baru (`ID UMKM`, `Nama UMKM`, `Lokasi`, `Sektor`, `Omzet/Bulan`, `Skor Kesehatan`, `Faktor Terlemah`, `Rekomendasi`) dengan pencarian, filter sektor/status, paginasi, ringkasan agregat, dan tambah data baru[cite: 6, 15].
6. **Cek Kesehatan Usaha & Lab Simulasi (`#form-data`):**
   - **Tab Kuesioner Penilaian:** Pertanyaan 6 faktor dengan tombol pilihan skala besar `1–5` + panel **Live Calculation** di sisi kanan yang menghitung skor `6–30`, status, dan rekomendasi secara langsung saat diisi, lalu mengirim hasil ke webhook saat disimpan[cite: 6, 14].
   - **Tab Lab Simulasi n8n:** Panel khusus pengujian/demo berisi 6 input/slider faktor, **7 tombol preset uji batas** (`12`, `13`, `18`, `19`, `24`, `25`, dan error `400`), pengukur waktu respons, dan respons JSON[cite: 6, 14].
7. **Profil & Undang Tim (`#profil`):** Detail profil usaha, generator kode undangan acak `NUSA-XXXXX` & masa berlaku, tombol salin kode & _magic link_, kirim undangan email pegawai, dan riwayat undangan[cite: 6, 11].
8. **Pusat Bantuan (`#help`):** Panduan penggunaan praktis dalam bahasa sehari-hari, arti 4 tingkat skor, cara membaca grafik Radar & Box-and-Whisker, serta FAQ singkat[cite: 6].

- **Asisten Konsultan AI (Floating Widget):** Tombol obrolan mengambang di pojok kanan bawah untuk memberi saran perbaikan berdasarkan faktor terlemah usaha, dengan respons lokal saat offline dan koneksi ke webhook AI saat aktif[cite: 6].

---

## 5. Arsitektur Database PostgreSQL, n8n & Docker

- **Skema Tabel PostgreSQL (`database/init.sql`):** `sektor`, `umkm`, `users`, `invites`, `survei`, dan `prediksi_log` (dengan `total_skor` terhitung otomatis `6–30` dan `CHECK` constraint skor `1–5` per faktor)[cite: 6].
- **Query Analitik (`Q1–Q9`):** Memanfaatkan `SELECT`, `WHERE`, `ORDER BY`, `CASE`, `INNER JOIN`, `LEFT JOIN ... IS NULL`, `GROUP BY`, agregat (`COUNT`, `AVG`, `MIN`, `MAX`), dan `HAVING` untuk mengisi grafik, tabel sektor, dan daftar UMKM yang belum disurvei[cite: 6, 8].
- **Trigger n8n:**
  - **Webhook** untuk alur _real-time_ di layar: `/webhook/predict` (validasi, hitung skor, simpan ke `prediksi_log` dengan `sumber = 'webhook'`, target respons `< 500 ms`), `/webhook/send-evaluation` (kirim laporan evaluasi ke Gmail), `/webhook/invite-pegawai` (kirim undangan + kode `NUSA-XXXXX` & _magic link_), dan `/webhook/ai-consultant`[cite: 6, 8].
  - **Schedule Trigger** (`*/10 * * * *` dan `0 7 * * *`) untuk pemantauan skor kritis (`total_skor < 13`) dan rekap berkala ke `prediksi_log` (`sumber = 'schedule'`)[cite: 6, 8].
- **Docker Compose & Keamanan:** Menjalankan layanan `postgres:16` (dengan _volume_ persisten & _healthcheck_) dan `n8n` dalam satu jaringan internal (`Host = postgres`, `Port = 5432`), menjaga data tetap aman saat `docker compose down` / `up`, serta menyimpan rahasia di `.env` (masuk `.gitignore`) dan contoh variabel di `.env.example`[cite: 6, 8].
