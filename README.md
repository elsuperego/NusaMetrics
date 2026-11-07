# NexaUMKM – StatUMKM Dashboard

StatUMKM: Sistem Asesmen Kesehatan Ekosistem UMKM untuk mengukur 6 faktor kesehatan organisasi UMKM dalam satu dashboard.

## Struktur Folder (Profesional)

```
.
├── index.html          # Redirect ke dashboard
├── index.php           # Redirect ke src/html/index.html
├── env                 # Environment variables
├── .htaccess           # CORS headers
│
├── src/                # Aset frontend
│   ├── html/
│   │   └── index.html  # Dashboard utama
│   ├── css/
│   │   ├── main.css    # Gaya utama dashboard
│   │   └── auth.css    # Gaya halaman auth/landing
│   ├── js/
│   │   ├── api.js      # Klien API backend
│   │   ├── auth.js     # Logika autentikasi & landing
│   │   ├── form.js     # Kuesioner 6 faktor
│   │   └── main.js     # Dashboard & komponen
│   └── assets/
│       ├── Panduan_Pengisian_SiSEHAT.pdf
│       └── data_asli.csv
│
├── backend/            # API PHP
│   ├── api.php         # Router REST API
│   ├── .htaccess       # CORS headers
│   ├── database.sql    # Skema database
│   └── php/
│       ├── config.php  # Konfigurasi DB & JWT
│       ├── db.php      # Helper PDO
│       └── validator.php # Validasi 6 faktor
│
├── specs/              # Spesifikasi proyek
├── .specify/           # Konfigurasi agen
├── .github/            # Aksi GitHub
├── .vscode/            # Pengaturan VS Code
└── references/         # Referensi proyek
```

## Deployment

1. Pastikan PHP 8.0+ dengan PDO MySQL aktif.
2. Buat database lalu import `backend/database.sql` untuk instalasi baru. Jangan mengimpor ulang database yang sudah berisi data hanya untuk memperbaiki koneksi.
3. Atur environment variables pada server jika berbeda dari konfigurasi lokal. PHP tidak memuat file `env` atau `.env` secara otomatis.
4. Sebelum memakai API terbaru, jalankan migrasi notifikasi untuk instalasi baru maupun database lama: `C:/xampp/php/php.exe backend/migrate.php --database=nexaumkm --apply`. Nama database harus sesuai konfigurasi server. Migrasi ini hanya menambahkan tabel notifikasi, tidak mengimpor ulang skema atau membuat notifikasi untuk penilaian lama. Detail kontrak API dan rollout: [backend/DATA_TRUTH.md](backend/DATA_TRUTH.md).

## Development

Untuk XAMPP lokal, aktifkan Apache dan MySQL, lalu buka `http://localhost/NexaUMKM/`.
Konfigurasi default di `backend/php/config.php`: host `localhost`, port `3306`, database `nexaumkm`, pengguna `root`, dan password kosong. Jika MySQL lokal memakai password atau port lain, sesuaikan environment server atau konfigurasi tersebut.

- Dashboard utama: `src/html/index.html`
- CSS: `src/css/`
- JavaScript: `src/js/`
- API: `backend/api.php`
- Uji data dan browser: [tests/README.md](tests/README.md)

Hasil dashboard memakai penilaian tersimpan atau perhitungan atas penilaian tersebut. Jika data belum ada, tampilan tetap kosong; kegagalan API ditampilkan sebagai error, bukan diganti angka contoh. Notifikasi dicatat hanya setelah formulir baru berhasil disimpan, dengan status baca per akun. Pengaturan jumlah baris tabel tetap merupakan preferensi lokal browser.