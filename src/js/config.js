/**
 * Konfigurasi Endpoint API NusaMetrics
 * - Di localhost/XAMPP: otomatis memakai ../../backend/api.php
 * - Di Vercel (production): isi PROD_API_BASE dengan URL backend PHP di VPS Altare,
 *   misal: 'https://api.domainkamu.com/backend/api.php'
 *   atau '/api/backend' jika memakai Vercel rewrite di vercel.json.
 */
(function () {
  var isLocal =
    location.hostname === 'localhost' ||
    location.hostname === '127.0.0.1' ||
    location.protocol === 'file:';

  var PROD_API_BASE = '';

  // Base URL webhook n8n dari browser (dipakai di InfinityFree karena firewall server
  // memblokir outbound PHP curl). Di localhost dikosongkan agar tetap lewat PHP (anti dobel).
  var PROD_N8N_WEBHOOK_BASE = 'https://animate-scrimmage-starry.ngrok-free.dev/webhook';

  window.NUSA_API_BASE = isLocal ? '' : PROD_API_BASE;
  window.NUSA_N8N_WEBHOOK_BASE = isLocal ? '' : PROD_N8N_WEBHOOK_BASE;
})();
