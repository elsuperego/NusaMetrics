<?php
// Muat backend/.env secara otomatis jika ada (tanpa bergantung penuh pada putenv)
$__envData = [];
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
        if ($__key !== '') {
            $__envData[$__key] = $__val;
            if (!isset($_ENV[$__key])) $_ENV[$__key] = $__val;
            if (function_exists('putenv') && getenv($__key) === false) {
                @putenv($__key . '=' . $__val);
            }
        }
    }
}
unset($__envFile, $__line, $__key, $__val);

if (!function_exists('cfgEnv')) {
    function cfgEnv(string $key, string $default = '', bool $allowEmpty = false): string {
        $val = getenv($key);
        if ($val !== false && ($allowEmpty || $val !== '')) return (string)$val;
        if (array_key_exists($key, $_ENV) && ($allowEmpty || $_ENV[$key] !== '')) return (string)$_ENV[$key];
        if (array_key_exists($key, $_SERVER) && ($allowEmpty || $_SERVER[$key] !== '')) return (string)$_SERVER[$key];
        return $default;
    }
}

define('DB_HOST',    cfgEnv('DB_HOST',    'localhost'));
define('DB_PORT',    cfgEnv('DB_PORT',    '3306'));
define('DB_NAME',    cfgEnv('DB_NAME',    'nexaumkm'));
define('DB_USER',    cfgEnv('DB_USER',    'root'));
define('DB_PASS',    cfgEnv('DB_PASS',    ''));
define('DB_CHARSET', 'utf8mb4');
define('APP_ENV',    cfgEnv('APP_ENV',    'development'));
define('APP_DEBUG',  APP_ENV === 'development');
define('CORS_ORIGIN', cfgEnv('CORS_ORIGIN', '*'));
define('JWT_SECRET', cfgEnv('JWT_SECRET',   'StatUMKM_JWT_Secret_Key_2026_XYZ'));
define('JWT_EXPIRE', 60 * 60 * 8);
define('APP_FRONTEND_URL', cfgEnv('APP_FRONTEND_URL', 'http://localhost/NexaUMKM/src/html/index.html'));
define('PAGE_LIMIT_DEFAULT', 15);
define('PAGE_LIMIT_MAX',    100);

// ── n8n Webhook URLs ────────────────────────────────────────────
define('N8N_ENABLED', strtolower(cfgEnv('N8N_ENABLED', 'true')) !== 'false');
define('N8N_WEBHOOK_REGISTER', cfgEnv('N8N_WEBHOOK_REGISTER', 'http://localhost:5678/webhook/register', true));
define('N8N_WEBHOOK_EVALUATE', cfgEnv('N8N_WEBHOOK_EVALUATE', 'http://localhost:5678/webhook/evaluate', true));
define('N8N_WEBHOOK_INVITE',   cfgEnv('N8N_WEBHOOK_INVITE',   'http://localhost:5678/webhook/invite-pegawai-v2', true));
define('N8N_WEBHOOK_REMINDER', cfgEnv('N8N_WEBHOOK_REMINDER', 'http://localhost:5678/webhook/pending_reminders', true));