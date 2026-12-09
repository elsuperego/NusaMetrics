<?php
// Muat backend/.env secara otomatis jika ada (memudahkan deploy di VPS/PHP-FPM)
$__envFile = dirname(__DIR__) . '/.env';
if (is_file($__envFile) && is_readable($__envFile)) {
    foreach (file($__envFile, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $__line) {
        $__line = trim($__line);
        if ($__line === '' || str_starts_with($__line, '#') || !str_contains($__line, '=')) {
            continue;
        }
        [$__key, $__val] = explode('=', $__line, 2);
        $__key = trim($__key);
        $__val = trim($__val);
        if (strlen($__val) >= 2 && (
            ($__val[0] === '"' && $__val[strlen($__val) - 1] === '"') ||
            ($__val[0] === "'" && $__val[strlen($__val) - 1] === "'")
        )) {
            $__val = substr($__val, 1, -1);
        }
        if ($__key !== '' && getenv($__key) === false) {
            putenv($__key . '=' . $__val);
            $_ENV[$__key] = $__val;
        }
    }
}
unset($__envFile, $__line, $__key, $__val);

define('DB_HOST',    getenv('DB_HOST')    ?: 'localhost');
define('DB_PORT',    getenv('DB_PORT')    ?: '3306');
define('DB_NAME',    getenv('DB_NAME')    ?: 'nexaumkm');
define('DB_USER',    getenv('DB_USER')    ?: 'root');
define('DB_PASS',    getenv('DB_PASS')    ?: '');
define('DB_CHARSET', 'utf8mb4');
define('APP_ENV',    getenv('APP_ENV')    ?: 'development');
define('APP_DEBUG',  APP_ENV === 'development');
define('CORS_ORIGIN', getenv('CORS_ORIGIN') ?: '*');
define('JWT_SECRET', getenv('JWT_SECRET')   ?: 'StatUMKM_JWT_Secret_Key_2026_XYZ');
define('JWT_EXPIRE', 60 * 60 * 8);
define('APP_FRONTEND_URL', getenv('APP_FRONTEND_URL') ?: 'http://localhost/NexaUMKM/src/html/index.html');
define('PAGE_LIMIT_DEFAULT', 15);
define('PAGE_LIMIT_MAX',    100);

// ── n8n Webhook URLs ────────────────────────────────────────────
define('N8N_WEBHOOK_REGISTER', getenv('N8N_WEBHOOK_REGISTER') ?: 'http://localhost:5678/webhook/register');
define('N8N_WEBHOOK_EVALUATE', getenv('N8N_WEBHOOK_EVALUATE') ?: 'http://localhost:5678/webhook/evaluate');
define('N8N_WEBHOOK_INVITE',   getenv('N8N_WEBHOOK_INVITE')   ?: 'http://localhost:5678/webhook/invite-pegawai-v2');
define('N8N_WEBHOOK_REMINDER', getenv('N8N_WEBHOOK_REMINDER') ?: 'http://localhost:5678/webhook/pending_reminders');