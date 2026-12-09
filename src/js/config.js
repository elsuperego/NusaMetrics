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

  window.NUSA_API_BASE = isLocal ? '' : PROD_API_BASE;
})();
