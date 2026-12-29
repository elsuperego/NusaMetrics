# NusaMetrics

Sistem Asesmen Kesehatan Organisasi UMKM berbasis web yang menggabungkan sudut pandang **Pemilik Usaha (Owner)** dan **Pegawai** ke dalam satu skor terukur, dashboard analitik, serta otomasi laporan email via n8n.

| Informasi | Detail |
| --- | --- |
| Aplikasi Live | [https://elkeren.site.je/](https://elkeren.site.je/) |
| Preview Frontend | [https://nusametrics.vercel.app/](https://nusametrics.vercel.app/) |
| Teknologi | HTML, CSS, JavaScript, Chart.js, PHP 8+, MySQL/MariaDB, n8n |
| Metode Penilaian | 6 Faktor Kesehatan Organisasi (INS, OV, LDI, WEQ, OPS, ECT) |

---

## Mengapa NusaMetrics?

Banyak UMKM sulit melihat kondisi internal usahanya secara objektif karena pemilik dan pegawai sering punya sudut pandang berbeda. NusaMetrics menyelesaikan masalah itu dengan alur sederhana:

1. **Owner mendaftarkan usaha** dan otomatis mendapat kode unik usaha (misal `UMKM429`).
2. **Owner mengundang pegawai** menggunakan kode acak `NUSA-XXXXX` atau Magic Link yang terkirim ke email.
3. **Owner dan pegawai mengisi kuesioner 6 faktor** (masing-masing menilai aspek yang relevan dengan perannya).
4. **Sistem menghitung skor komposit otomatis** (skala 1-5), mengklasifikasikan tingkat kesehatan usaha, menampilkan grafik & rekomendasi di dashboard, lalu mengirim laporan via email.

---

## 6 Faktor yang Diukur

| Kode | Faktor | Pengisi | Bobot |
| --- | --- | --- | --- |
| `INS` | Sumber Daya Kelembagaan | Owner | 20% |
| `OV` | Nilai dan Budaya Organisasi | Pegawai | 18% |
| `LDI` | Keterlibatan Kepemimpinan | Pegawai | 17% |
| `WEQ` | Kualitas Lingkungan dan Proses Kerja | Pegawai | 15% |
| `OPS` | Stabilitas Operasional | Owner | 15% |
| `ECT` | Konektivitas Ekonomi | Owner | 15% |

**Klasifikasi Skor Kesehatan:**
- `4.00 - 5.00` : Sangat Sehat
- `3.00 - 3.99` : Sehat
- `2.00 - 2.99` : Cukup Sehat
- `< 2.00` : Kurang Sehat

---

## Otomasi Workflow n8n

Seluruh workflow n8n sudah diekspor dalam format JSON bersih (tanpa kredensial maupun API key) di root repository:

| Modul | File JSON | Pemicu | Fungsi |
| --- | --- | --- | --- |
| Modul 1 | `n8n-workflow-register-hermes.json` | `POST /webhook/register` | Menyusun dan mengirim email sambutan via Hermes Bridge & Gmail |
| Modul 2 | `n8n-workflow-evaluate-hermes.json` | `POST /webhook/evaluate` | Validasi skor, menyusun ringkasan & rekomendasi via Hermes Bridge, lalu kirim laporan HTML ke Gmail |
| Modul 3 | `n8n-workflow-invite.json` | `POST /webhook/invite-pegawai-v2` | Mengirim kode undangan `NUSA-XXXXX` dan Magic Link pegawai ke Gmail |
| Modul 4 | `n8n-workflow-reminder-hermes.json` | Jadwal tanggal 1 jam 08.00 | Mengirim pengingat evaluasi bulanan untuk periode yang belum selesai |
| Bonus | `n8n-workflow-ai-consultant-hermes.json` | `POST /webhook/ai-consultant` | Webhook konsultasi AI berbasis konteks data UMKM dari database |

Di halaman dashboard juga tersedia **Nusa Asisten**, fitur chat analitik yang langsung membaca data profil, progres tim, skor 6 faktor, butir jawaban terendah, serta perbandingan dengan sektor sejenis di MySQL (dengan fallback jawaban berbasis data lokal saat layanan LLM tidak aktif).

---

## Fitur Dashboard

- **Beranda** - Ringkasan skor kesehatan, status evaluasi terbaru, grafik kategori, dan performa 6 faktor.
- **Profil Faktor** - Grafik radar dan rincian skor per faktor.
- **Distribusi** - Histogram sebaran skor, statistik kuartil (Q1, median, Q3), dan deteksi outlier.
- **Perbandingan** - Perbandingan antar faktor, gap analysis, dan ringkasan per sektor.
- **UMKM & Rekomendasi** - Tabel direktori usaha lengkap dengan pencarian, filter, dan saran prioritas.
- **Ringkasan UMKM & Formulir Data** - Pengisian kuesioner 6 faktor, pengiriman ulang laporan email, serta manajemen periode evaluasi.
- **Profil Saya & Undang Tim** - Generator kode undangan `NUSA-XXXXX`, Magic Link, dan riwayat undangan.

---

## Struktur Folder

```text
.
|-- index.html                             # Redirect ke src/html/index.html
|-- src/
|   |-- html/                              # Landing page dan aplikasi dashboard
|   |-- css/                               # Stylesheet dan tema NusaMetrics
|   |-- js/                                # Konfigurasi, API client, auth, form, dashboard, chatbot
|   `-- assets/                            # Dataset baseline dan panduan pengisian PDF
|-- backend/
|   |-- api.php                            # REST API PHP 8+ (PDO MySQL)
|   |-- php/                               # config.php, db.php, validator.php
|   |-- full_schema_phpmyadmin.sql         # Skema lengkap siap import di phpMyAdmin
|   |-- database.sql                       # Skema database utama
|   |-- migrate.php                        # Script migrasi CLI
|   `-- migrations/                        # File migrasi inkremental
|-- sql/                                   # Script inisialisasi dan seed 428 data UMKM
|-- n8n-workflow-*.json                    # Export workflow n8n (Modul 1-4 + AI Consultant)
|-- docker-compose.yml                     # Konfigurasi Docker lokal
`-- DEPLOY.md                              # Panduan deploy (InfinityFree & Vercel/Alwaysdata)
```

---

## Cara Menjalankan Secara Lokal (XAMPP)

1. Aktifkan **Apache** dan **MySQL** di XAMPP.
2. Buat database `nexaumkm`, lalu import `backend/full_schema_phpmyadmin.sql` (opsional: import `sql/mysql/01_seed_428.sql` untuk data baseline).
3. Salin `backend/.env.example` menjadi `backend/.env` dan sesuaikan kredensial MySQL lokal.
4. Buka `http://localhost/NexaUMKM/` di browser.
5. Untuk menguji otomasi email, import file `n8n-workflow-*.json` ke n8n (`http://localhost:5678`), hubungkan credential Gmail OAuth2, lalu aktifkan workflow.

## Cek Kesehatan Backend

Endpoint diagnostik tanpa membocorkan kredensial tersedia di:

```text
GET /backend/api.php?action=health
```

Menampilkan versi PHP, status file `.env`, koneksi database, dan kelengkapan skema tabel.
