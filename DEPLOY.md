# Panduan Deploy Hybrid: Frontend di Vercel + Backend PHP & MySQL di VPS Altare

## 1. Push ke Repo GitHub Milik Sendiri
Saat ini remote `origin` masih mengarah ke `https://github.com/Andavi-dap/NexaUMKM`.
Buat repository baru (kosong, tanpa README) di akun GitHub kamu, lalu jalankan di folder project:

```powershell
git remote set-url origin https://github.com/USERNAME_KAMU/NAMA_REPO_KAMU.git
git push -u origin main
```

> Catatan: Jangan commit file `.env`, `backend/.env`, `env`, atau `tests.zip`.

---

## 2. Deploy Frontend ke Vercel (via GitHub Login)
1. Buka [vercel.com](https://vercel.com) → **Continue with GitHub** (pakai akun GitHub kamu).
2. Klik **Add New → Project** → pilih repo GitHub kamu.
3. Pengaturan Build:
   - **Framework Preset:** `Other`
   - **Build Command:** *(kosongkan)*
   - **Output Directory:** *(kosongkan / `.`)*
4. Klik **Deploy**.
   - File `.vercelignore` sudah mengecualikan `backend/`, `sql/`, `env`, dll agar tidak ikut ter-publish ke Vercel.

---

## 3. Setup Backend PHP + MariaDB di VPS Altare (Ubuntu/Debian)
Masuk ke VPS via SSH, lalu jalankan:

### A. Install Nginx, PHP 8.2, dan MariaDB
```bash
sudo apt update
sudo apt install -y nginx mariadb-server php8.2-fpm php8.2-mysql php8.2-curl php8.2-mbstring git unzip
```

### B. Buat Database & Import Skema
```bash
sudo mariadb -e "CREATE DATABASE nexaumkm CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
sudo mariadb -e "CREATE USER 'nusa_user'@'127.0.0.1' IDENTIFIED BY 'GANTI_PASSWORD_KUAT';"
sudo mariadb -e "GRANT ALL PRIVILEGES ON nexaumkm.* TO 'nusa_user'@'127.0.0.1'; FLUSH PRIVILEGES;"
```

Clone repo ke `/var/www/nusametrics`, lalu import SQL & migrasi:
```bash
sudo mkdir -p /var/www/nusametrics
cd /var/www/nusametrics
sudo git clone https://github.com/USERNAME_KAMU/NAMA_REPO_KAMU.git .

cp backend/.env.example backend/.env
nano backend/.env   # isi DB_PASS, JWT_SECRET, CORS_ORIGIN, APP_FRONTEND_URL

mariadb -u nusa_user -p nexaumkm < backend/database.sql
php backend/migrate.php --database=nexaumkm --apply
```

### C. Konfigurasi Nginx (`/etc/nginx/sites-available/nusametrics-api`)
```nginx
server {
    listen 80;
    server_name _;
    root /var/www/nusametrics;

    # Blokir akses langsung ke file sensitif
    location ~* ^/backend/(\.env|database\.sql|DATA_TRUTH\.md|migrate\.php|php/|migrations/|tests/) {
        deny all;
        return 404;
    }

    location = /backend/api.php {
        include snippets/fastcgi-php.conf;
        fastcgi_pass unix:/run/php/php8.2-fpm.sock;
    }

    location / {
        return 404;
    }
}
```
Aktifkan config Nginx:
```bash
sudo ln -sf /etc/nginx/sites-available/nusametrics-api /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
```

### D. Beri HTTPS untuk Backend (Wajib untuk Vercel HTTPS)
Jika belum punya domain + SSL di VPS, pakai **Cloudflare Tunnel** (gratis, tidak butuh port 80/443 publik):
- **Mode cepat (URL sementara):**
  ```bash
  cloudflared tunnel --url http://127.0.0.1:80
  ```
- **Mode permanen:** Buat tunnel di dashboard Cloudflare Zero Trust dengan domain gratis/sendiri → arahkan ke `http://127.0.0.1:80`.

*(Alternatif jika VPS punya IPv4 publik HTTP `http://IP_VPS` tanpa SSL: tambahkan `rewrites` di `vercel.json` agar `/api/backend` di-proxy oleh Vercel ke `http://IP_VPS/backend/api.php`.)*

---

## 4. Hubungkan Frontend Vercel ↔ Backend VPS
Edit `src/js/config.js`:
```js
var PROD_API_BASE = 'https://api-tunnel-kamu.trycloudflare.com/backend/api.php';
```
Lalu `git add src/js/config.js && git commit -m "chore: set production API URL" && git push` — Vercel akan otomatis redeploy!
