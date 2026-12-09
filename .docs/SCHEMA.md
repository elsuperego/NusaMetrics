# SCHEMA.md — Skema PostgreSQL, Query Analitik & Kontrak Trigger n8n (NusaMetrics)

## 1. Aturan Matematis, Pemetaan Faktor & Ambang Batas Klasifikasi

Seluruh lapisan aplikasi (Front End, REST API, PostgreSQL, dan n8n) wajib mematuhi rumus dan ambang batas berikut:

### A. 6 Kolom Faktor Wajib (Bilangan Bulat `1` sampai `5`)

1. `sumber_daya` — **Sumber Daya** (Ketersediaan modal, NIB/legalitas, & dukungan kelembagaan)
2. `kepemimpinan` — **Kepemimpinan** (Arahan strategis, pengambilan keputusan, & dukungan ke tim)
3. `lingkungan_kerja` — **Lingkungan Kerja** (Proses operasional harian, SOP, & kenyamanan kerja)
4. `nilai_organisasi` — **Nilai Organisasi** (Budaya kerja, kolaborasi, & kebiasaan bersama)
5. `stabilitas` — **Stabilitas** (Ketahanan arus kas, pencatatan keuangan, & adaptasi inovasi)
6. `kinerja` — **Kinerja** (Pertumbuhan penjualan, pemasaran digital, & daya saing pasar)

_(Catatan Kuesioner Mendalam: Jika pengguna mengisi butir pertanyaan detail per faktor di tab Kuesioner, sistem otomatis menghitung rata-rata tiap faktor lalu membulatkannya ke bilangan bulat `1–5` sebelum dikirim ke API/Webhook agar 100% kompatibel dengan skema 6 faktor utama.)_

### B. Rumus Total Skor (`6` – `30` Poin)

$$\text{total\_skor} = \text{sumber\_daya} + \text{kepemimpinan} + \text{lingkungan\_kerja} + \text{nilai\_organisasi} + \text{stabilitas} + \text{kinerja}$$

### C. 4 Kelas Status Kesehatan & Warna Semantik

| Rentang Skor | `status` (Database/API) | `label` (Tampilan UI)                 | Warna Hex | Rekomendasi Standar                                                                       |
| :----------- | :---------------------- | :------------------------------------ | :-------- | :---------------------------------------------------------------------------------------- |
| `25 – 30`    | `SANGAT_SEHAT`          | `Sangat Sehat (Best Practice)`        | `#10B981` | Pertahankan kinerja! Jadikan praktik usaha ini sebagai standar operasional.               |
| `19 – 24`    | `SEHAT`                 | `Sehat (Perlu Perhatian)`             | `#F59E0B` | Kondisi usaha sudah baik. Fokus tingkatkan faktor yang nilainya masih di bawah rata-rata. |
| `13 – 18`    | `CUKUP_SEHAT`           | `Cukup Sehat (Perlu Intervensi)`      | `#EF4444` | Perlu perbaikan terstruktur pada 1–2 faktor kesehatan organisasi sebelum ekspansi.        |
| `6 – 12`     | `KURANG_SEHAT`          | `Kurang Sehat (Prioritas Intervensi)` | `#B91C1C` | Prioritas intervensi segera! Lakukan evaluasi menyeluruh dan konsultasi pendamping UMKM.  |

### D. 7 Skenario Pengujian Nilai Batas (Wajib Lulus di Lab Simulasi & Webhook)

1. `total_skor = 12` (`[2, 2, 2, 2, 2, 2]`) $\rightarrow$ `KURANG_SEHAT` (HTTP `200`)
2. `total_skor = 13` (`[3, 2, 2, 2, 2, 2]`) $\rightarrow$ `CUKUP_SEHAT` (HTTP `200`)
3. `total_skor = 18` (`[3, 3, 3, 3, 3, 3]`) $\rightarrow$ `CUKUP_SEHAT` (HTTP `200`)
4. `total_skor = 19` (`[4, 3, 3, 3, 3, 3]`) $\rightarrow$ `SEHAT` (HTTP `200`)
5. `total_skor = 24` (`[4, 4, 4, 4, 4, 4]`) $\rightarrow$ `SEHAT` (HTTP `200`)
6. `total_skor = 25` (`[5, 4, 4, 4, 4, 4]`) $\rightarrow$ `SANGAT_SEHAT` (HTTP `200`)
7. Input tidak valid (skor `0`, `6`, kosong, atau format `id_umkm` salah) $\rightarrow$ HTTP `400 Bad Request` (`success: false`).

---

## 2. Skema Database PostgreSQL (`database/init.sql`)

```sql
CREATE TABLE sektor (
  sektor_id   SERIAL PRIMARY KEY,
  nama_sektor VARCHAR(40) NOT NULL UNIQUE
);

CREATE TABLE umkm (
  id_umkm       VARCHAR(12) PRIMARY KEY CHECK (id_umkm ~ '^UMKM[0-9]{3,5}$'),
  nama_umkm     VARCHAR(100) NOT NULL,
  sektor_id     INT NOT NULL REFERENCES sektor(sektor_id),
  kota          VARCHAR(50) NOT NULL,
  omzet_bulanan BIGINT DEFAULT 0,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE users (
  user_id       SERIAL PRIMARY KEY,
  id_umkm       VARCHAR(12) NOT NULL REFERENCES umkm(id_umkm) ON DELETE CASCADE,
  nama_lengkap  VARCHAR(120),
  email         VARCHAR(150) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          VARCHAR(20) NOT NULL CHECK (role IN ('owner', 'pegawai')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE invites (
  invite_code   VARCHAR(20) PRIMARY KEY, -- Format NUSA-XXXXX
  id_umkm       VARCHAR(12) NOT NULL REFERENCES umkm(id_umkm) ON DELETE CASCADE,
  invited_email VARCHAR(150),
  status        VARCHAR(20) NOT NULL DEFAULT 'aktif' CHECK (status IN ('aktif', 'terpakai', 'kedaluwarsa')),
  expires_at    TIMESTAMPTZ NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE survei (
  survei_id        SERIAL PRIMARY KEY,
  id_umkm          VARCHAR(12) NOT NULL REFERENCES umkm(id_umkm) ON DELETE CASCADE,
  user_id          INT REFERENCES users(user_id) ON DELETE SET NULL,
  tanggal          DATE NOT NULL DEFAULT CURRENT_DATE,
  sumber_daya      SMALLINT NOT NULL CHECK (sumber_daya      BETWEEN 1 AND 5),
  kepemimpinan     SMALLINT NOT NULL CHECK (kepemimpinan     BETWEEN 1 AND 5),
  lingkungan_kerja SMALLINT NOT NULL CHECK (lingkungan_kerja BETWEEN 1 AND 5),
  nilai_organisasi SMALLINT NOT NULL CHECK (nilai_organisasi BETWEEN 1 AND 5),
  stabilitas       SMALLINT NOT NULL CHECK (stabilitas       BETWEEN 1 AND 5),
  kinerja          SMALLINT NOT NULL CHECK (kinerja          BETWEEN 1 AND 5),
  total_skor       SMALLINT GENERATED ALWAYS AS (
    sumber_daya + kepemimpinan + lingkungan_kerja +
    nilai_organisasi + stabilitas + kinerja
  ) STORED
);

CREATE TABLE prediksi_log (
  log_id      SERIAL PRIMARY KEY,
  id_umkm     VARCHAR(12) NOT NULL,
  total_skor  SMALLINT NOT NULL,
  status      VARCHAR(20) NOT NULL,
  sumber      VARCHAR(15) NOT NULL CHECK (sumber IN ('webhook', 'schedule')),
  dibuat_pada TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Seed master sektor dasar
INSERT INTO sektor (nama_sektor) VALUES
  ('Kuliner'),
  ('Fashion'),
  ('Kriya'),
  ('Jasa'),
  ('Perdagangan')
ON CONFLICT (nama_sektor) DO NOTHING;
```

_(Catatan Dataset 428 Responden: Data `UMKM001` sampai `UMKM428` dimuat lewat `database/seed_428.sql` atau perintah `psql \copy`. Setiap pendaftaran Owner baru di aplikasi otomatis memakai nomor urut mulai dari `UMKM429`.)_

---

## 3. Query SQL Analitik Wajib (Q1–Q9 untuk API & Node Postgres n8n)

Gunakan query-query resmi berikut untuk mengisi grafik dashboard dan workflow pemantauan n8n:

```sql
-- Q1. UMKM dengan skor SANGAT_SEHAT (>= 25), urut skor tertinggi
SELECT id_umkm, tanggal, total_skor
FROM survei
WHERE total_skor >= 25
ORDER BY total_skor DESC, id_umkm ASC;

-- Q2. Klasifikasi status kesehatan tiap survei menggunakan CASE
SELECT id_umkm, total_skor,
       CASE
         WHEN total_skor >= 25 THEN 'SANGAT_SEHAT'
         WHEN total_skor >= 19 THEN 'SEHAT'
         WHEN total_skor >= 13 THEN 'CUKUP_SEHAT'
         ELSE 'KURANG_SEHAT'
       END AS status_kesehatan
FROM survei
ORDER BY total_skor DESC, id_umkm ASC;

-- Q3. Gabungan data survei lengkap dengan nama UMKM dan sektor (INNER JOIN 3 tabel)
SELECT u.id_umkm, u.nama_umkm, k.nama_sektor, u.kota, u.omzet_bulanan,
       s.tanggal, s.total_skor
FROM survei s
JOIN umkm   u ON u.id_umkm   = s.id_umkm
JOIN sektor k ON k.sektor_id = u.sektor_id
ORDER BY s.survei_id DESC;

-- Q4. Menemukan UMKM yang belum pernah mengisi survei (LEFT JOIN + IS NULL)
SELECT u.id_umkm, u.nama_umkm, u.kota
FROM umkm u
LEFT JOIN survei s ON s.id_umkm = u.id_umkm
WHERE s.survei_id IS NULL;

-- Q5. Jumlah survei dan rata-rata skor per sektor (untuk Kartu Distribusi Sektor)
SELECT k.nama_sektor,
       COUNT(*)                    AS jumlah_survei,
       ROUND(AVG(s.total_skor), 2) AS rata_skor
FROM survei s
JOIN umkm   u ON u.id_umkm   = s.id_umkm
JOIN sektor k ON k.sektor_id = u.sektor_id
GROUP BY k.nama_sektor
ORDER BY rata_skor DESC;

-- Q6. Filter sektor dengan rata-rata skor >= 18 menggunakan HAVING
SELECT k.nama_sektor,
       COUNT(*)                    AS jumlah_survei,
       ROUND(AVG(s.total_skor), 2) AS rata_skor
FROM survei s
JOIN umkm   u ON u.id_umkm   = s.id_umkm
JOIN sektor k ON k.sektor_id = u.sektor_id
GROUP BY k.nama_sektor
HAVING AVG(s.total_skor) >= 18
ORDER BY rata_skor DESC;

-- Q7. Sebaran 4 kelas kesehatan (untuk Grafik Donut Dashboard Home)
SELECT CASE
         WHEN total_skor >= 25 THEN 'SANGAT_SEHAT'
         WHEN total_skor >= 19 THEN 'SEHAT'
         WHEN total_skor >= 13 THEN 'CUKUP_SEHAT'
         ELSE 'KURANG_SEHAT'
       END AS status_kesehatan,
       COUNT(*) AS jumlah
FROM survei
GROUP BY status_kesehatan
ORDER BY MIN(total_skor) DESC;

-- Q8. Rata-rata tiap faktor dari 6 dimensi (untuk Grafik Radar & Bar Perbandingan)
SELECT ROUND(AVG(sumber_daya), 2)      AS sumber_daya,
       ROUND(AVG(kepemimpinan), 2)     AS kepemimpinan,
       ROUND(AVG(lingkungan_kerja), 2) AS lingkungan_kerja,
       ROUND(AVG(nilai_organisasi), 2) AS nilai_organisasi,
       ROUND(AVG(stabilitas), 2)       AS stabilitas,
       ROUND(AVG(kinerja), 2)          AS kinerja
FROM survei;

-- Q9. UMKM yang disurvei lebih dari sekali beserta rata-rata skornya
SELECT u.id_umkm, u.nama_umkm,
       COUNT(s.survei_id)          AS jumlah_survei,
       ROUND(AVG(s.total_skor), 2) AS rata_skor
FROM umkm u
JOIN survei s ON s.id_umkm = u.id_umkm
GROUP BY u.id_umkm, u.nama_umkm
HAVING COUNT(s.survei_id) > 1
ORDER BY rata_skor DESC;
```

---

## 4. Kontrak Trigger n8n (Webhook & Schedule)

Semua workflow n8n memiliki jalur pemicu (_trigger_) spesifik agar tidak saling bertabrakan:

### A. `POST /webhook/predict` (Prediksi Real-Time + Simpan ke `prediksi_log`)

- **Alur Node:** `Webhook (POST /predict)` $\rightarrow$ `Code` (validasi integer `1–5` & hitung total `6–30`) $\rightarrow$ `IF ({{ $json.success }})` $\rightarrow$ Cabang `true`: `Postgres` (Insert ke `prediksi_log` dengan `sumber = 'webhook'`) $\rightarrow$ `Respond to Webhook (200)` | Cabang `false`: `Respond to Webhook (400)`.
- **Request JSON:**
  ```json
  {
    "id_umkm": "UMKM429",
    "sumber_daya": 4,
    "kepemimpinan": 4,
    "lingkungan_kerja": 5,
    "nilai_organisasi": 4,
    "stabilitas": 3,
    "kinerja": 4
  }
  ```
- **Response Sukses (`200 OK`, target `< 500 ms`):**
  ```json
  {
    "success": true,
    "data": {
      "id_umkm": "UMKM429",
      "total_skor": 24,
      "status": "SEHAT",
      "label": "Sehat (Perlu Perhatian)",
      "rekomendasi": "Kondisi usaha sudah baik. Fokus tingkatkan faktor Stabilitas yang nilainya paling rendah.",
      "warna": "#F59E0B",
      "detail_per_faktor": {
        "sumber_daya": 4,
        "kepemimpinan": 4,
        "lingkungan_kerja": 5,
        "nilai_organisasi": 4,
        "stabilitas": 3,
        "kinerja": 4
      }
    }
  }
  ```
- **Response Gagal (`400 Bad Request`):**
  ```json
  {
    "success": false,
    "errors": ["sumber_daya harus bilangan bulat 1-5"]
  }
  ```

### B. `POST /webhook/send-evaluation` (Kirim Laporan Evaluasi HTML ke Gmail)

- **Alur Node:** `Webhook (POST /send-evaluation)` $\rightarrow$ `Gmail / Send Email` (template HTML bersih berbranding **NusaMetrics**) $\rightarrow$ `Respond to Webhook (200)`.
- **Request JSON:**
  ```json
  {
    "id_umkm": "UMKM429",
    "nama_umkm": "Kedai Kopi Nusa",
    "email_tujuan": "budi@usahakita.id",
    "total_skor": 24,
    "status": "SEHAT",
    "label": "Sehat (Perlu Perhatian)",
    "faktor": {
      "sumber_daya": 4,
      "kepemimpinan": 4,
      "lingkungan_kerja": 5,
      "nilai_organisasi": 4,
      "stabilitas": 3,
      "kinerja": 4
    },
    "rekomendasi": "Fokus perkuat pencatatan kas harian dan cadangan dana operasional."
  }
  ```

### C. `POST /webhook/invite-pegawai` (Undangan Karyawan dengan Kode `NUSA-XXXXX`)

- **Request JSON:**
  ```json
  {
    "id_umkm": "UMKM429",
    "nama_umkm": "Kedai Kopi Nusa",
    "invite_code": "NUSA-84X9K",
    "invited_email": "ani.pegawai@gmail.com",
    "magic_link": "http://localhost:8080/app.html?invite=NUSA-84X9K#register",
    "expires_at": "2026-12-03T20:00:00+07:00"
  }
  ```
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "message": "Undangan berhasil dikirim ke ani.pegawai@gmail.com"
  }
  ```

### D. `POST /webhook/ai-consultant` (Chatbot Konsultan AI NusaMetrics)

- **Request JSON:**
  ```json
  {
    "id_umkm": "UMKM429",
    "nama_umkm": "Kedai Kopi Nusa",
    "skor_terakhir": 24,
    "faktor_terendah": "stabilitas",
    "pesan_user": "Bagaimana cara menstabilkan arus kas kedai kopi saya?"
  }
  ```
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "reply": "Berdasarkan skor Stabilitas usaha Anda (3/5), langkah pertama adalah memisahkan rekening kas harian kedai dari rekening pribadi dan mencatat stok bahan baku mingguan."
  }
  ```

### E. `Schedule Trigger` (Pemantauan Skor Kritis & Ringkasan Berkala)

- **Jadwal Cron:** `*/10 * * * *` (pemantauan skor kritis setiap 10 menit) dan `0 7 * * *` (rekap harian pukul 07:00 WIB).
- **Alur Node:** `Schedule Trigger` $\rightarrow$ `Postgres` (ambil data `total_skor < 13` atau rekap `Q5` & `Q7`) $\rightarrow$ `IF` $\rightarrow$ `Postgres` (catat ke `prediksi_log` dengan `sumber = 'schedule'`) $\rightarrow$ `Gmail / Telegram` (kirim peringatan otomatis).

---

## 5. Kontrak Lingkungan Docker & Keamanan (`.env.example`)

- **Jaringan Internal Docker Compose:** Di dalam n8n, kredensial Postgres wajib menggunakan `Host = postgres` dan `Port = 5432` (bukan `localhost`).
- **Keamanan Kredensial:** File `.env` asli wajib masuk ke `.gitignore`. Hanya `.env.example` berikut yang disimpan di repositori:
  ```env
  POSTGRES_DB=nusametrics_db
  POSTGRES_USER=nusametrics_admin
  POSTGRES_PASSWORD=GANTI_DENGAN_SANDI_KUAT
  N8N_ENCRYPTION_KEY=GANTI_DENGAN_OPENSSL_RAND_HEX_16
  GENERIC_TIMEZONE=Asia/Jakarta
  N8N_WEBHOOK_BASE_URL=http://localhost:5678/webhook
  ```
