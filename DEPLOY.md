# Panduan Deploy NusaMetrics

## Opsi A — Hosting Gratis InfinityFree (All-in-One: Frontend + Backend + MySQL)
InfinityFree memakai proteksi JS Anti-Bot (`__test` cookie), sehingga Frontend & Backend harus ditaruh **di 1 domain InfinityFree yang sama** (tidak dipisah dengan Vercel).

### 1. Siapkan Database di Panel InfinityFree
1. Buka **Control Panel (VistaPanel) → MySQL Databases** → buat database baru (misal `if0_XXXXXX_nexaumkm`).
2. Catat **MySQL Hostname** (misal `sql308.infinityfree.com`), **Database Name**, **Username**, dan **Password**.
3. Buka **phpMyAdmin** untuk database tersebut → tab **Import**:
   - Import [backend/full_schema_phpmyadmin.sql](backend/full_schema_phpmyadmin.sql) (sudah lengkap termasuk `owner_id`, `id_umkm`, `invites`, `evaluation_periods`, `notifications`).
   - *(Opsional untuk mengisi 428 data baseline UMKM)*: Import [sql/mysql/01_seed_428.sql](sql/mysql/01_seed_428.sql).

### 2. Upload File ke `htdocs/` (via FileZilla / File Manager)
Upload folder/file berikut ke dalam `htdocs/` di InfinityFree:
- `index.html`
- `src/`
- `backend/`

> **JANGAN upload** `node_modules/`, `tests/`, `tests.zip`, `references/`, `.git/`, atau file `env` di root.

### 3. Buat `htdocs/backend/.env`
Di dalam folder `htdocs/backend/`, buat file `.env` berisi:
```ini
DB_HOST=sql308.infinityfree.com
DB_PORT=3306
DB_NAME=if0_XXXXXX_nexaumkm
DB_USER=if0_XXXXXX
DB_PASS=PASSWORD_MYSQL_KAMU

APP_ENV=production
CORS_ORIGIN=*
APP_FRONTEND_URL=https://domain-kamu.infinityfreeapp.com/src/html/index.html
JWT_SECRET=ISI_STRING_ACAK_MINIMAL_32_KARAKTER

# Opsional (Groq AI di free tier InfinityFree tergantung izin outbound curl server)
GROQ_API_KEY=
GROQ_MODEL=qwen/qwen3.8-27b
```
File `backend/.htaccess` sudah dikonfigurasi untuk memblokir akses langsung ke `.env`, `.sql`, dan folder internal `php/`.

---

## Opsi B — Hybrid: Frontend di Vercel + Backend PHP & MySQL di Alwaysdata / VPS

### 1. Deploy Frontend ke Vercel (via GitHub)
1. Buka [vercel.com](https://vercel.com) → **Continue with GitHub**.
2. Import repo GitHub kamu → **Framework Preset:** `Other`, biarkan *Build Command* & *Output Directory* kosong → **Deploy**.
   - File `.vercelignore` otomatis mengecualikan `backend/`, `sql/`, `.env`, dll.

### 2. Setup Backend di Alwaysdata (Gratis, PHP 8 + MySQL + SSH + HTTPS)
1. Daftar di [alwaysdata.com](https://www.alwaysdata.com/) (Free Plan).
2. Buat database MySQL di panel **Databases → MySQL**, dan aktifkan **Remote access → SSH**.
3. Login SSH lalu clone & setup:
```bash
git clone https://github.com/elsuperego/NusaMetrics.git ~/nusametrics
cd ~/nusametrics
cp backend/.env.example backend/.env
nano backend/.env
mysql -h mysql-<account>.alwaysdata.net -u <db_user> -p <db_name> < backend/database.sql
php backend/migrate.php --database=<db_name> --apply
```
4. Di **Web → Sites → Modify**, atur **Type: PHP** dan **Root directory: `/nusametrics/backend`**.
5. Isi `PROD_API_BASE` di `src/js/config.js` dengan `https://<account>.alwaysdata.net/api.php`, lalu `git push` agar Vercel otomatis redeploy.
