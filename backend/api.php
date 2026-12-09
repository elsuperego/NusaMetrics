<?php
/**
 * StatUMKM — REST API (single-file router)
 *
 * Letakkan file ini di root backend, contoh:
 *   /htdocs/nexaumkm/backend/api.php
 *
 * Endpoint yang tersedia:
 *   POST   /api.php?action=register          — daftar akun baru
 *   POST   /api.php?action=login             — login, dapatkan token
 *   POST   /api.php?action=submit            — kirim formulir 6 faktor  [token required]
 *   GET    /api.php?action=submissions       — daftar submission saya   [token required]
 *   GET    /api.php?action=dashboard         — agregat dashboard         [token required]
 *   GET    /api.php?action=umkm_list         — tabel UMKM + skor         [token required]
 *   GET    /api.php?action=umkm_owners       — daftar owner terdaftar     [public]
 *   GET    /api.php?action=factor_averages   — rata-rata 6 faktor        [token required]
 */

require_once __DIR__ . '/php/config.php';
require_once __DIR__ . '/php/db.php';
require_once __DIR__ . '/php/validator.php';

// ── CORS headers ──────────────────────────────────────────────
header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: '  . CORS_ORIGIN);
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { http_response_code(204); exit; }

// ── Helpers ───────────────────────────────────────────────────
/** @return never */
function respond(bool $success, $data = null, string $message = '', int $code = 200): void {
    http_response_code($code);
    echo json_encode(['success'=>$success, 'message'=>$message, 'data'=>$data], JSON_UNESCAPED_UNICODE);
    exit;
}

function bodyJson(): array {
    $raw = file_get_contents('php://input');
    $data = $raw ? json_decode($raw, true) : [];
    if (!is_array($data)) respond(false, null, 'Body JSON tidak valid.', 400);
    return $data;
}

function integerParam($value, int $min, int $max): int {
    if ((!is_int($value) && !is_string($value)) ||
        !preg_match('/^\d+$/D', (string)$value) ||
        filter_var($value, FILTER_VALIDATE_INT) === false ||
        (int)$value < $min || (int)$value > $max) {
        respond(false, null, 'Parameter bilangan bulat di luar rentang.', 400);
    }
    return (int)$value;
}

function userProfile(int $id): array {
    $user = DB::fetchOne(
        'SELECT id AS user_id, umkm_name, email, role, lokasi, sektor, omzet, is_active, owner_id, id_umkm
         FROM users WHERE id = ?', [$id]
    );
    if (!$user) respond(false, null, 'Pengguna tidak ditemukan.', 401);
    if (!$user['is_active']) respond(false, null, 'Akun tidak aktif.', 403);
    $user['user_id'] = (int)$user['user_id'];
    $user['is_active'] = (bool)$user['is_active'];
    $user['owner_id'] = $user['owner_id'] === null ? null : (int)$user['owner_id'];
    if ($user['role'] === 'employee') {
        if ($user['owner_id'] !== null) {
            $owner = DB::fetchOne(
                'SELECT umkm_name, lokasi, sektor, omzet, id_umkm FROM users WHERE id = ? AND role = "owner" AND is_active = 1',
                [$user['owner_id']]
            );
            if ($owner) {
                foreach (['umkm_name', 'lokasi', 'sektor', 'omzet'] as $field) $user[$field] = $owner[$field];
                if (empty($user['id_umkm']) && !empty($owner['id_umkm'])) {
                    $user['id_umkm'] = $owner['id_umkm'];
                }
            }
        }
        // Jika owner_id null (misal: kode UMKM baru/generate lokal),
        // lanjutkan dengan data milik sendiri tanpa perlu merge owner profile.
    }
    $user['umkm_id'] = $user['id_umkm'] ?? null;
    return $user;
}

function currentUser(): array {
    $auth = requireAuth();
    return userProfile((int)($auth['user_id'] ?? 0));
}

function factorAverages(): ?array {
    $data = DB::fetchOne(
        'SELECT ROUND(AVG(score_ins), 4) AS avg_ins,
                ROUND(AVG(score_ov),  4) AS avg_ov,
                ROUND(AVG(score_ldi), 4) AS avg_ldi,
                ROUND(AVG(score_weq), 4) AS avg_weq,
                ROUND(AVG(score_ops), 4) AS avg_ops,
                ROUND(AVG(score_ect), 4) AS avg_ect,
                ROUND(AVG(score_composite), 4) AS avg_composite,
                COUNT(*) AS total_submissions
         FROM submissions
         WHERE validation_pass = 1'
    );
    if ($data) {
        foreach (['ins', 'ov', 'ldi', 'weq', 'ops', 'ect'] as $factor) {
            $value = $data['avg_'.$factor];
            $data['avg_'.$factor.'_5'] = $value === null ? null : round((float)$value * 5, 2);
        }
    }
    return $data;
}

function resolveOwnerId(array $user): int {
    if (($user['role'] ?? '') === 'owner') return (int)$user['user_id'];
    if (($user['role'] ?? '') === 'employee') return (int)($user['owner_id'] ?? 0);
    return 0;
}

function createOrGetPeriod(int $ownerId, int $createdBy): ?array {
    if ($ownerId <= 0) return null;
    $p = DB::fetchOne(
        "SELECT * FROM evaluation_periods WHERE owner_id = ? AND status IN ('open','published') ORDER BY id DESC LIMIT 1",
        [$ownerId]
    );
    if ($p) return $p;
    $bulan = [
        1=>'Januari', 2=>'Februari', 3=>'Maret', 4=>'April', 5=>'Mei', 6=>'Juni',
        7=>'Juli', 8=>'Agustus', 9=>'September', 10=>'Oktober', 11=>'November', 12=>'Desember'
    ];
    $baseName = 'Evaluasi ' . ($bulan[(int)date('n')] ?? date('F')) . ' ' . date('Y');
    $name = $baseName;
    $suffix = 2;
    while (DB::fetchOne('SELECT id FROM evaluation_periods WHERE owner_id = ? AND period_name = ?', [$ownerId, $name])) {
        $name = $baseName . ' (' . $suffix++ . ')';
    }
    DB::execute(
        "INSERT INTO evaluation_periods (owner_id, period_name, status, min_employee_responses, started_at, created_by)
         VALUES (?, ?, 'open', 1, NOW(), ?)",
        [$ownerId, $name, $createdBy]
    );
    return DB::fetchOne('SELECT * FROM evaluation_periods WHERE id = ?', [(int)DB::pdo()->lastInsertId()]);
}

function collectPeriodRecipients(int $ownerId, int $periodId): array {
    $recipientRows = DB::fetchAll(
        'SELECT DISTINCT u.email
           FROM users u
          WHERE u.is_active = 1
            AND (u.id = ? OR (u.owner_id = ? AND u.id IN (
                  SELECT s.user_id FROM submissions s
                   WHERE s.period_id = ? AND s.role = "employee"
                     AND s.status IN ("submitted","validated")
            )))',
        [$ownerId, $ownerId, $periodId]
    );
    $emails = [];
    foreach ($recipientRows as $row) {
        $addr = strtolower(trim((string)($row['email'] ?? '')));
        if ($addr !== '' && filter_var($addr, FILTER_VALIDATE_EMAIL) && !in_array($addr, $emails, true)) {
            $emails[] = $addr;
        }
    }
    return $emails;
}

function sendEvaluationWebhook(array $payload): array {
    $ch = curl_init(N8N_WEBHOOK_EVALUATE);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_POST, true);
    curl_setopt($ch, CURLOPT_HTTPHEADER, ['Content-Type: application/json']);
    curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($payload));
    curl_setopt($ch, CURLOPT_TIMEOUT, 8);
    $body = curl_exec($ch);
    $err = curl_error($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    return ['ok' => ($err === '' && $code >= 200 && $code < 300), 'status' => $code, 'error' => $err, 'body' => $body];
}

function calculatePeriodResult(int $periodId, int $ownerId): ?array {
    if ($periodId <= 0 || $ownerId <= 0) return null;
    $period = DB::fetchOne('SELECT * FROM evaluation_periods WHERE id = ? AND owner_id = ?', [$periodId, $ownerId]);
    if (!$period) return null;

    $ownerSub = DB::fetchOne(
        "SELECT * FROM submissions
         WHERE period_id = ? AND role = 'owner' AND validation_pass = 1 AND user_id = ?
         ORDER BY id DESC LIMIT 1",
        [$periodId, $ownerId]
    );
    $empSubs = DB::fetchAll(
        "SELECT s.* FROM submissions s
         JOIN users u ON u.id = s.user_id
         WHERE s.period_id = ? AND s.role = 'employee' AND s.status IN ('submitted','validated') AND u.owner_id = ?
         ORDER BY s.id",
        [$periodId, $ownerId]
    );
    if (!$ownerSub || count($empSubs) < max(1, (int)$period['min_employee_responses'])) {
        return null;
    }

    $scores = [
        'INS' => (float)$ownerSub['score_ins'],
        'OPS' => (float)$ownerSub['score_ops'],
        'ECT' => (float)$ownerSub['score_ect'],
        'OV'  => array_sum(array_map(fn($r) => (float)$r['score_ov'], $empSubs)) / count($empSubs),
        'LDI' => array_sum(array_map(fn($r) => (float)$r['score_ldi'], $empSubs)) / count($empSubs),
        'WEQ' => array_sum(array_map(fn($r) => (float)$r['score_weq'], $empSubs)) / count($empSubs),
    ];
    $weights = ['INS' => 0.20, 'OV' => 0.18, 'LDI' => 0.17, 'WEQ' => 0.15, 'OPS' => 0.15, 'ECT' => 0.15];
    $composite = 0.0;
    foreach ($weights as $k => $w) $composite += $scores[$k] * $w;
    $composite = round($composite, 4);
    $score5 = round($composite * 5, 2);
    $category = $composite >= 0.80 ? 'SANGAT SEHAT'
              : ($composite >= 0.60 ? 'SEHAT'
              : ($composite >= 0.40 ? 'CUKUP SEHAT' : 'KURANG SEHAT'));

    // Sinkronkan juga baris submission milik owner agar v_submission_summary tetap akurat
    DB::exec(
        'UPDATE submissions
         SET score_ov = ?, score_ldi = ?, score_weq = ?,
             score_composite = ?, score_on_5 = ?, health_category = ?,
             status = "validated", validation_pass = 1, validated_at = COALESCE(validated_at, NOW())
         WHERE id = ?',
        [
            round($scores['OV'], 4), round($scores['LDI'], 4), round($scores['WEQ'], 4),
            $composite, $score5, $category, (int)$ownerSub['id']
        ]
    );

    $existing = DB::fetchOne('SELECT id FROM evaluation_results WHERE owner_id = ? AND period_id = ?', [$ownerId, $periodId]);
    if ($existing) {
        $rid = (int)$existing['id'];
        DB::exec(
            'UPDATE evaluation_results
             SET score_composite = ?, score_on_5 = ?, health_category = ?, respondent_count = ?,
                 status = "published", calculated_at = NOW(), published_at = NOW()
             WHERE id = ?',
            [$composite, $score5, $category, count($empSubs) + 1, $rid]
        );
        DB::exec('DELETE FROM result_factor_scores WHERE result_id = ?', [$rid]);
    } else {
        $rid = DB::execute(
            'INSERT INTO evaluation_results
               (owner_id, period_id, score_composite, score_on_5, health_category, respondent_count, status, calculated_at, published_at)
             VALUES (?, ?, ?, ?, ?, ?, "published", NOW(), NOW())',
            [$ownerId, $periodId, $composite, $score5, $category, count($empSubs) + 1]
        );
    }
    foreach ($scores as $factor => $val) {
        $n = in_array($factor, ['INS', 'OPS', 'ECT'], true) ? 1 : count($empSubs);
        DB::execute(
            'INSERT INTO result_factor_scores (result_id, factor_key, factor_score, respondent_count)
             VALUES (?, ?, ?, ?)',
            [$rid, $factor, round($val, 4), $n]
        );
    }
    DB::exec("UPDATE evaluation_periods SET completed_at = COALESCE(completed_at, NOW()) WHERE id = ?", [$periodId]);

    // ── Kirim laporan evaluasi ke n8n (fire-and-forget) ──
    $owner = DB::fetchOne('SELECT email, umkm_name, id_umkm, lokasi, sektor FROM users WHERE id = ?', [$ownerId]);
    if ($owner) {
        $recipientEmails = collectPeriodRecipients($ownerId, $periodId);
        sendEvaluationWebhook([
            'email'             => $owner['email'],
            'recipients'        => $recipientEmails,
            'umkm_name'         => $owner['umkm_name'],
            'id_umkm'           => $owner['id_umkm'] ?? '',
            'lokasi'            => $owner['lokasi'] ?? '',
            'sektor'            => $owner['sektor'] ?? '',
            'period_name'       => $period['period_name'] ?? 'Evaluasi Terbaru',
            'score_on_5'        => $score5,
            'health_category'   => $category,
            'respondent_count'  => count($empSubs) + 1,
            'factor_scores'     => [
                'INS' => round(($scores['INS'] ?? 0) * 5, 2),
                'OV'  => round(($scores['OV'] ?? 0) * 5, 2),
                'LDI' => round(($scores['LDI'] ?? 0) * 5, 2),
                'WEQ' => round(($scores['WEQ'] ?? 0) * 5, 2),
                'OPS' => round(($scores['OPS'] ?? 0) * 5, 2),
                'ECT' => round(($scores['ECT'] ?? 0) * 5, 2),
            ],
        ]);
    }

    return [
        'result_id'        => $rid,
        'scores'           => $scores,
        'composite'        => ['composite' => $composite, 'scoreOn5' => $score5, 'category' => $category],
        'score_composite'  => $composite,
        'score_on_5'       => $score5,
        'health_category'  => $category,
        'respondent_count' => count($empSubs) + 1,
        'employee_count'   => count($empSubs),
    ];
}

// ── JWT helpers ────────────────────────────────────────────────
function b64UrlEncode(string $data): string {
    return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
}
function b64UrlDecode(string $data): string {
    $pad = strlen($data) % 4;
    if ($pad) $data .= str_repeat('=', 4 - $pad);
    return base64_decode(strtr($data, '-_', '+/'));
}

function jwtEncode(array $payload): string {
    $header     = b64UrlEncode(json_encode(['alg'=>'HS256','typ'=>'JWT']));
    $payload['exp'] = time() + JWT_EXPIRE;
    $body       = b64UrlEncode(json_encode($payload));
    $sig        = b64UrlEncode(hash_hmac('sha256', "$header.$body", JWT_SECRET, true));
    return "$header.$body.$sig";
}

function jwtDecode(string $token): ?array {
    $parts = explode('.', trim($token));
    if (count($parts) !== 3) return null;
    [$header, $body, $sig] = $parts;
    $expectedSig = b64UrlEncode(hash_hmac('sha256', "$header.$body", JWT_SECRET, true));
    if (!hash_equals($expectedSig, $sig)) return null;
    $data = json_decode(b64UrlDecode($body), true);
    if (!$data || ($data['exp'] ?? 0) < time()) return null;
    return $data;
}

function requireAuth(): array {
    $authHeader = '';
    if (!empty($_SERVER['HTTP_AUTHORIZATION'])) {
        $authHeader = $_SERVER['HTTP_AUTHORIZATION'];
    } elseif (!empty($_SERVER['REDIRECT_HTTP_AUTHORIZATION'])) {
        $authHeader = $_SERVER['REDIRECT_HTTP_AUTHORIZATION'];
    } elseif (function_exists('apache_request_headers')) {
        $hdrs = apache_request_headers();
        $authHeader = $hdrs['Authorization'] ?? $hdrs['authorization'] ?? '';
    }

    // Strip "Bearer " prefix (with or without space)
    $token = trim(preg_replace('/^Bearer\s+/i', '', $authHeader));

    $payload = $token ? jwtDecode($token) : null;
    if (!$payload) {
        respond(false, null, 'Tidak terautentikasi. Silakan login.', 401);
    }
    return $payload;
}

// ── Router ────────────────────────────────────────────────────
$action = $_GET['action'] ?? '';
$method = $_SERVER['REQUEST_METHOD'];

try {
    match (true) {

        // ── POST /api.php?action=register ─────────────────────
        $action === 'register' && $method === 'POST' => (function () {
            $body = bodyJson();
            $role = $body['role'] ?? 'owner';

            $email = is_string($body['email'] ?? null) ? strtolower(trim($body['email'])) : '';
            $password = $body['password'] ?? null;
            $profileErrors = [];
            if (!in_array($role, ['owner', 'employee'], true)) {
                $profileErrors[] = ['field'=>'role', 'code'=>'INVALID_ROLE', 'message'=>'Peran harus owner atau employee.'];
            }
            if (strlen($email) > 180 || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
                $profileErrors[] = ['field'=>'email', 'code'=>'INVALID_EMAIL', 'message'=>'Format email tidak valid.'];
            }
            if (!is_string($password) || mb_strlen($password) < 8) {
                $profileErrors[] = ['field'=>'password', 'code'=>'TOO_SHORT', 'message'=>'Kata sandi minimal 8 karakter.'];
            }
            if ($role === 'owner' && (!is_string($body['umkm_name'] ?? null) ||
                mb_strlen(trim($body['umkm_name'])) < 2 || mb_strlen(trim($body['umkm_name'])) > 150)) {
                $profileErrors[] = ['field'=>'umkm_name', 'code'=>'INVALID_NAME', 'message'=>'Nama UMKM harus 2 sampai 150 karakter.'];
            }

            // For employees or owners: validate id_umkm format if provided
            $idUmkm = null;
            $idUmkmRaw = $body['id_umkm'] ?? $body['umkm_id'] ?? null;
            if (is_string($idUmkmRaw) && preg_match('/^UMKM\d+$/i', trim($idUmkmRaw))) {
                $idUmkm = strtoupper(trim($idUmkmRaw));
            }

            if (!empty($profileErrors)) {
                respond(false, ['errors'=>array_values($profileErrors)],
                    'Data registrasi tidak valid.', 422);
            }

            // Cek email duplikat
            $existing = DB::fetchOne('SELECT id FROM users WHERE email = ?',
                [$email]);
            if ($existing) respond(false, null, 'Email sudah terdaftar.', 409);

            // Cek duplikat owner untuk UMKM yang sama
            if ($role === 'owner') {
                $existingOwner = DB::fetchOne(
                    'SELECT id FROM users WHERE role = "owner" AND LOWER(TRIM(umkm_name)) = LOWER(TRIM(?))',
                    [$body['umkm_name'] ?? '']
                );
                if ($existingOwner) {
                    respond(false, null, 'UMKM "' . ($body['umkm_name'] ?? '') . '" sudah memiliki Owner terdaftar. Pendaftaran Owner baru untuk UMKM yang sama tidak diperbolehkan.', 409);
                }
            }

            $ownerId = null;
            $inviteCode = '';
            if ($role === 'employee') {
                // ── Via KODE UNDANGAN (prioritas): validasi + resolve owner ──
                $inviteCode = is_string($body['invite_code'] ?? null) ? strtoupper(trim($body['invite_code'])) : '';
                if ($inviteCode !== '') {
                    if (!preg_match('/^NUSA-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{5}$/', $inviteCode)) {
                        respond(false, null, 'Format kode undangan tidak valid. Contoh: NUSA-XXXXX.', 422);
                    }
                    // Tandai kedaluwarsa permanen
                    $expired = DB::fetchAll('SELECT id FROM invites WHERE status="aktif" AND expires_at < NOW()');
                    foreach ($expired as $row) {
                        DB::exec('UPDATE invites SET status="kedaluwarsa" WHERE id = ?', [$row['id']]);
                    }
                    $invite = DB::fetchOne(
                        'SELECT i.*, u.umkm_name FROM invites i JOIN users u ON u.id = i.owner_id
                         WHERE i.invite_code = ? AND u.is_active = 1',
                        [$inviteCode]
                    );
                    if (!$invite) {
                        respond(false, null, 'Kode undangan tidak ditemukan. Periksa kembali kodenya.', 404);
                    }
                    if ($invite['status'] === 'dicabut') {
                        respond(false, null, 'Kode undangan telah dicabut oleh pemilik usaha.', 410);
                    }
                    if ($invite['status'] === 'terpakai') {
                        respond(false, null, 'Kode undangan sudah digunakan.', 409);
                    }
                    if ($invite['status'] === 'kedaluwarsa' || strtotime($invite['expires_at']) < time()) {
                        DB::exec('UPDATE invites SET status="kedaluwarsa" WHERE id = ?', [$invite['id']]);
                        respond(false, null, 'Kode undangan sudah kedaluwarsa. Minta kode baru ke pemilik usaha.', 410);
                    }
                    $invitedEmail = strtolower(trim((string)($invite['invited_email'] ?? '')));
                    if ($invitedEmail !== '' && !hash_equals($invitedEmail, $email)) {
                        respond(false, null, 'Email pendaftaran harus sama dengan email penerima undangan.', 422);
                    }
                    $ownerId = (int)$invite['owner_id'];
                }
                // ── Fallback: owner_id / id_umkm (legacy dropdown) ──
                elseif (!$body['owner_id']) {
                    if ($idUmkm) {
                        $ownerFromCode = DB::fetchOne(
                            'SELECT id FROM users WHERE role = "owner" AND is_active = 1 AND id_umkm = ?',
                            [$idUmkm]
                        );
                        if ($ownerFromCode) {
                            $ownerId = (int)$ownerFromCode['id'];
                        }
                    } elseif (isset($body['owner_id'])) {
                        $ownerId = integerParam($body['owner_id'], 1, 4294967295);
                    }
                } else {
                    $ownerId = integerParam($body['owner_id'], 1, 4294967295);
                }

                if ($ownerId) {
                    $owner = DB::fetchOne(
                        'SELECT umkm_name, lokasi, sektor, omzet FROM users WHERE id = ? AND role = "owner" AND is_active = 1',
                        [$ownerId]
                    );
                    if (!$owner) respond(false, null, 'Owner tidak ditemukan atau tidak aktif.', 422);
                    // Browser business fields are never authoritative for employees.
                    $body = array_merge($body, $owner);
                } else {
                    // No owner found - proceed with fallback data from body or empty values
                    $body['umkm_name'] = $body['umkm_name'] ?? ('Organisasi ' . ($idUmkm ?? 'UNKNOWN'));
                    $body['lokasi'] = $body['lokasi'] ?? '';
                    $body['sektor'] = $body['sektor'] ?? '';
                    $body['omzet'] = null;
                }
            }

            // Simpan user
            // Owner baru: generate id_umkm otomatis (lanjutkan deret UMKM### tertinggi)
            if ($role === 'owner' && !$idUmkm) {
                $maxRow = DB::fetchOne(
                    "SELECT MAX(CAST(SUBSTRING(id_umkm, 5) AS UNSIGNED)) AS max_num
                     FROM users WHERE id_umkm REGEXP '^UMKM[0-9]+$'"
                );
                $nextNum = (int)($maxRow['max_num'] ?? 0) + 1;
                // Hindari bentrok (unique) — naikkan sampai bebas
                do {
                    $candidate = 'UMKM' . $nextNum;
                    $taken = DB::fetchOne('SELECT id FROM users WHERE id_umkm = ?', [$candidate]);
                    if (!$taken) { $idUmkm = $candidate; break; }
                    $nextNum++;
                } while ($nextNum < 999999);
            }

            $hash = password_hash($password, PASSWORD_BCRYPT);
            $id   = DB::execute(
                'INSERT INTO users (umkm_name,email,password_hash,role,lokasi,sektor,omzet,owner_id,id_umkm)
                 VALUES (?,?,?,?,?,?,?,?,?)',
                [
                    $role === 'employee' ? $body['umkm_name'] : trim($body['umkm_name']),
                    $email,
                    $hash,
                    $role,
                    $role === 'employee' ? $body['lokasi'] : (trim($body['lokasi'] ?? '') ?: null),
                    $role === 'employee' ? $body['sektor'] : (trim($body['sektor'] ?? '') ?: null),
                    $role === 'employee' ? $body['omzet'] : (is_numeric($body['omzet'] ?? '') ? (int)$body['omzet'] : null),
                    $ownerId,
                    $idUmkm,
                ]
            );

            $profile = userProfile($id);
            // Ensure id_umkm and umkm_id are included in response
            $profile['id_umkm'] = $idUmkm ?? $profile['id_umkm'] ?? null;
            $profile['umkm_id'] = $profile['id_umkm'];

            // Tandai kode undangan terpakai (jika pegawai daftar via invite_code)
            if ($role === 'employee' && $inviteCode !== '') {
                DB::exec(
                    'UPDATE invites SET status="terpakai", used_at = NOW(), used_by = ? WHERE invite_code = ?',
                    [$id, $inviteCode]
                );
            }

            // ── Kirim notifikasi registrasi ke n8n (fire-and-forget) ──
            $n8nPayload = json_encode([
                'email'      => $email,
                'umkm_name'  => $profile['umkm_name'],
                'sektor'     => $profile['sektor'] ?? '',
                'lokasi'     => $profile['lokasi'] ?? '',
                'role'       => $role,
                'id_umkm'    => $profile['id_umkm'] ?? '',
            ]);
            $ch = curl_init(N8N_WEBHOOK_REGISTER);
            curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
            curl_setopt($ch, CURLOPT_POST, true);
            curl_setopt($ch, CURLOPT_HTTPHEADER, ['Content-Type: application/json']);
            curl_setopt($ch, CURLOPT_POSTFIELDS, $n8nPayload);
            curl_setopt($ch, CURLOPT_TIMEOUT, 5);
            curl_exec($ch);
            curl_close($ch);

            $token = jwtEncode(['user_id'=>$id, 'role'=>$role, 'email'=>$email, 'umkm_name'=>$profile['umkm_name']]);
            respond(true, ['token'=>$token] + $profile, 'Registrasi berhasil.');
        })(),

        // ── POST /api.php?action=login ────────────────────────
        $action === 'login' && $method === 'POST' => (function () {
            $body  = bodyJson();
            $email = strtolower(trim($body['email'] ?? ''));
            $pwd   = $body['password'] ?? '';

             $user = DB::fetchOne(
                 'SELECT id, umkm_name, email, password_hash, role, is_active,
                         lokasi, sektor, omzet
                  FROM users WHERE email = ?', [$email]);

             if (!$user || !password_verify($pwd, $user['password_hash'])) {
                 respond(false, null, 'Email atau kata sandi salah.', 401);
             }
             if (!$user['is_active']) {
                 respond(false, null, 'Akun tidak aktif. Hubungi admin.', 403);
             }

             $user = userProfile((int)$user['id']);
             $token = jwtEncode([
                 'user_id'   => $user['user_id'],
                 'role'      => $user['role'],
                 'email'     => $user['email'],
                 'umkm_name' => $user['umkm_name'],
             ]);
             respond(true, ['token'=>$token] + $user, 'Login berhasil.');
        })(),

        // ── POST /api.php?action=submit ───────────────────────
        $action === 'me' && $method === 'GET' => (function () {
            respond(true, currentUser());
        })(),

        $action === 'notifications' && $method === 'GET' => (function () {
            $user = currentUser();
            $limit = integerParam($_GET['limit'] ?? 20, 1, PAGE_LIMIT_MAX);
            $beforeId = isset($_GET['before_id']) ? integerParam($_GET['before_id'], 1, PHP_INT_MAX) : null;
            $rows = DB::fetchAll(
                "SELECT id, user_id, submission_id, type, title, message,
                        DATE_FORMAT(created_at, '%Y-%m-%dT%H:%i:%s.%fZ') AS created_at,
                        DATE_FORMAT(read_at, '%Y-%m-%dT%H:%i:%s.%fZ') AS read_at
                 FROM notifications WHERE user_id = ?" . ($beforeId === null ? '' : ' AND id < ?') .
                ' ORDER BY id DESC LIMIT ?',
                $beforeId === null ? [$user['user_id'], $limit + 1] : [$user['user_id'], $beforeId, $limit + 1]
            );
            $hasMore = count($rows) > $limit;
            if ($hasMore) array_pop($rows);
            foreach ($rows as &$row) {
                foreach (['id', 'user_id', 'submission_id'] as $key) $row[$key] = (int)$row[$key];
            }
            unset($row);
            $unread = DB::fetchOne('SELECT COUNT(*) AS cnt FROM notifications WHERE user_id = ? AND read_at IS NULL', [$user['user_id']]);
            respond(true, [
                'rows' => $rows, 'unread_count' => (int)$unread['cnt'], 'limit' => $limit,
                'next_before_id' => $hasMore ? $rows[count($rows) - 1]['id'] : null,
            ]);
        })(),

        $action === 'notifications_read' && $method === 'POST' => (function () {
            $user = currentUser();
            $body = bodyJson();
            $all = ($body['all'] ?? false) === true;
            if (($all && array_key_exists('id', $body)) || (!$all && (!isset($body['id']) || array_key_exists('all', $body)))) {
                respond(false, null, 'Kirim all=true atau id saja.', 400);
            }
            $id = $all ? null : integerParam($body['id'], 1, PHP_INT_MAX);
            $updated = DB::exec(
                'UPDATE notifications SET read_at = UTC_TIMESTAMP(6) WHERE user_id = ? AND read_at IS NULL' .
                ($all ? '' : ' AND id = ?'),
                $all ? [$user['user_id']] : [$user['user_id'], $id]
            );
            respond(true, ['updated' => $updated]);
        })(),

        $action === 'submit' && $method === 'POST' => (function () {
            $auth = currentUser();
            $body = bodyJson();
            $role = $auth['role'];
            if (!in_array($role, ['owner', 'employee'], true)) {
                respond(false, null, 'Peran tidak dapat mengisi evaluasi.', 403);
            }

            $ownerId = resolveOwnerId($auth);
            if ($ownerId <= 0) {
                respond(false, null, 'Akun belum terhubung ke pemilik UMKM.', 403);
            }

            $period = !empty($body['period_id'])
                ? DB::fetchOne('SELECT * FROM evaluation_periods WHERE id = ? AND owner_id = ?', [(int)$body['period_id'], $ownerId])
                : createOrGetPeriod($ownerId, (int)$auth['user_id']);
            if (!$period || !in_array($period['status'], ['open', 'published'], true)) {
                respond(false, null, 'Periode evaluasi tidak tersedia atau sudah ditutup.', 409);
            }
            $periodId = (int)$period['id'];

            // Cek apakah user sudah mengisi di periode aktif ini (atau legacy sebelum period_id ada jika baru 1 periode)
            $periodCount = (int)(DB::fetchOne('SELECT COUNT(*) AS cnt FROM evaluation_periods WHERE owner_id = ?', [$ownerId])['cnt'] ?? 1);
            $alreadySubmitted = DB::fetchOne(
                'SELECT id FROM submissions WHERE user_id = ? AND (period_id = ?' . ($periodCount <= 1 ? ' OR period_id IS NULL' : '') . ') LIMIT 1',
                [$auth['user_id'], $periodId]
            );
            if ($alreadySubmitted) {
                respond(false, null, 'Anda sudah mengirim evaluasi pada periode ini.', 409);
            }

            // Resolve identity from the DB so previously issued tokens survive owner edits.
            $submitData = array_merge($body, [
                'email'     => $auth['email']     ?? '',
                'umkm_name' => $auth['umkm_name'],
                'role'      => $role,
            ]);

            $result = Validator::validateSubmission($submitData, $role);

            if ($role === 'employee' && !$result['valid']) {
                respond(false, [
                    'errors'   => $result['errors'],
                    'warnings' => $result['warnings'],
                ], 'Formulir ditolak: '.count($result['errors']).' error ditemukan.', 422);
            }

            // Cek submission owner di periode aktif (opsional: pegawai boleh mengisi duluan, hasil gabungan dihitung saat owner & pegawai lengkap)
            $ownerSubmission = DB::fetchOne(
                'SELECT s.id, s.score_ins, s.score_ops, s.score_ect, s.score_ov, s.score_ldi, s.score_weq, s.user_id
                 FROM submissions s
                 WHERE s.role = "owner" AND s.validation_pass = 1 AND s.user_id = ?
                   AND (s.period_id = ? OR s.period_id IS NULL)
                 ORDER BY s.submitted_at DESC, s.id DESC LIMIT 1',
                [$ownerId, $periodId]
            );

            // Simpan log validasi & submission
            $pdo = DB::pdo();
            $pdo->beginTransaction();
            $combinedResult = null;

            try {
                $factorSchema = [
                    'INS'=>['max'=>3,'codes'=>['ins_oh1'=>'OH-1','ins_oh2'=>'OH-2','ins_oh3'=>'OH-3',
                                              'ins_oh4'=>'OH-4','ins_oh5'=>'OH-5','ins_oh6'=>'OH-6']],
                    'OV' =>['max'=>5,'codes'=>['ov_oh18'=>'OH-18','ov_oh19'=>'OH-19','ov_oh20'=>'OH-20',
                                              'ov_oh21'=>'OH-21','ov_oh22'=>'OH-22','ov_oh23'=>'OH-23',
                                              'ov_oh24'=>'OH-24','ov_oh25'=>'OH-25']],
                    'LDI'=>['max'=>5,'codes'=>['ldi_oh7'=>'OH-7','ldi_oh8'=>'OH-8','ldi_oh9'=>'OH-9',
                                              'ldi_oh10'=>'OH-10','ldi_oh11'=>'OH-11','ldi_oh12'=>'OH-12']],
                    'WEQ'=>['max'=>5,'codes'=>['weq_oh13'=>'OH-13','weq_oh14'=>'OH-14','weq_oh15'=>'OH-15',
                                              'weq_oh16'=>'OH-16','weq_oh17'=>'OH-17']],
                    'OPS'=>['max'=>5,'codes'=>['ops_oh26'=>'OH-26','ops_oh27'=>'OH-27','ops_oh28'=>'OH-28',
                                              'ops_oh29'=>'OH-29','ops_oh30'=>'OH-30','ops_oh31'=>'OH-31']],
                    'ECT'=>['max'=>5,'codes'=>['ect_oh32'=>'OH-32','ect_oh33'=>'OH-33','ect_oh34'=>'OH-34',
                                              'ect_oh35'=>'OH-35']],
                ];

                if ($role === 'owner') {
                    $composite = $result['composite'];

                    DB::execute(
                        'INSERT INTO submissions
                           (user_id,period_id,role,status,validation_pass,validated_at,
                            score_ins,score_ov,score_ldi,score_weq,score_ops,score_ect,
                            score_composite,score_on_5,health_category)
                         VALUES (?,?,?,?,?,NOW(),?,?,?,?,?,?,?,?,?)',
                        [
                            $auth['user_id'],
                            $periodId,
                            $role,
                            $result['valid'] ? 'validated' : 'rejected',
                            $result['valid'] ? 1 : 0,
                            $result['scores']['INS']['normScore'] ?? null,
                            $result['scores']['OV']['normScore']  ?? null,
                            $result['scores']['LDI']['normScore'] ?? null,
                            $result['scores']['WEQ']['normScore'] ?? null,
                            $result['scores']['OPS']['normScore'] ?? null,
                            $result['scores']['ECT']['normScore'] ?? null,
                            $composite['composite'] ?? null,
                            $composite['scoreOn5']  ?? null,
                            $composite['category']  ?? null,
                        ]
                    );
                    $submissionId = (int)$pdo->lastInsertId();

                    foreach ($result['clean_data']['answers'] as $qId => $val) {
                        $fKey = strtoupper(explode('_',$qId)[0]);
                        $code = $factorSchema[$fKey]['codes'][$qId] ?? '';
                        $max  = $factorSchema[$fKey]['max']         ?? 5;
                        DB::execute(
                            'INSERT INTO answers (submission_id,factor_key,question_id,question_code,answer_value,scale_max)
                             VALUES (?,?,?,?,?,?)',
                            [$submissionId, $fKey, $qId, $code, $val, $max]
                        );
                    }

                    foreach (array_merge(
                        array_map(fn($e)=>array_merge($e,['level'=>'error']),   $result['errors']),
                        array_map(fn($w)=>array_merge($w,['level'=>'warning']), $result['warnings'])
                    ) as $log) {
                        DB::execute(
                            'INSERT INTO validation_log
                               (submission_id,level,factor_key,field_name,error_code,message)
                             VALUES (?,?,?,?,?,?)',
                            [
                                $submissionId,
                                $log['level'],
                                $log['factor'] ?? null,
                                $log['field']  ?? null,
                                $log['code'],
                                $log['message'],
                            ]
                        );
                    }
                } else {
                    DB::execute(
                        'INSERT INTO submissions
                           (user_id,period_id,role,status,validation_pass,
                            score_ins,score_ov,score_ldi,score_weq,score_ops,score_ect,
                            score_composite,score_on_5,health_category)
                         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
                        [
                            $auth['user_id'],
                            $periodId,
                            $role,
                            'submitted',
                            0,
                            null,
                            $result['scores']['OV']['normScore']  ?? null,
                            $result['scores']['LDI']['normScore'] ?? null,
                            $result['scores']['WEQ']['normScore'] ?? null,
                            null,
                            null,
                            $result['composite']['composite'] ?? null,
                            $result['composite']['scoreOn5']  ?? null,
                            $result['composite']['category']  ?? null,
                        ]
                    );

                    $submissionId = (int)$pdo->lastInsertId();

                    foreach ($result['clean_data']['answers'] as $qId => $val) {
                        $fKey = strtoupper(explode('_',$qId)[0]);
                        $code = $factorSchema[$fKey]['codes'][$qId] ?? '';
                        $max  = $factorSchema[$fKey]['max']         ?? 5;
                        DB::execute(
                            'INSERT INTO answers (submission_id,factor_key,question_id,question_code,answer_value,scale_max)
                             VALUES (?,?,?,?,?,?)',
                            [$submissionId, $fKey, $qId, $code, $val, $max]
                        );
                    }

                    foreach (array_merge(
                        array_map(fn($e)=>array_merge($e,['level'=>'error']),   $result['errors']),
                        array_map(fn($w)=>array_merge($w,['level'=>'warning']), $result['warnings'])
                    ) as $log) {
                        DB::execute(
                            'INSERT INTO validation_log
                               (submission_id,level,factor_key,field_name,error_code,message)
                             VALUES (?,?,?,?,?,?)',
                            [
                                $submissionId,
                                $log['level'],
                                $log['factor'] ?? null,
                                $log['field']  ?? null,
                                $log['code'],
                                $log['message'],
                            ]
                        );
                    }
                }

                if ($result['valid']) {
                    // Pastikan employee submission lama tanpa period_id ikut dihitung jika di periode awal
                    if ($role === 'owner') {
                        DB::exec('UPDATE submissions SET period_id = ? WHERE user_id = ? AND period_id IS NULL', [$periodId, $auth['user_id']]);
                    }
                    $combinedResult = calculatePeriodResult($periodId, $ownerId);
                    DB::exec(
                        'INSERT INTO notifications (user_id, submission_id, type, title, message, created_at)
                         VALUES (?, ?, ?, ?, ?, UTC_TIMESTAMP(6))',
                        [$auth['user_id'], $submissionId, 'submission_submitted',
                         'Formulir tersimpan', 'Formulir Anda berhasil disimpan pada ' . $period['period_name'] . '.']
                    );
                }
                $pdo->commit();
            } catch (Throwable $e) {
                $pdo->rollBack();
                respond(false, null,
                    APP_DEBUG ? 'Database error: '.$e->getMessage() : 'Gagal menyimpan data.',
                    500);
            }

            if ($role === 'owner' && !$result['valid']) {
                respond(false, [
                    'errors'        => $result['errors'],
                    'warnings'      => $result['warnings'],
                    'submission_id' => $submissionId,
                ], 'Formulir ditolak: '.count($result['errors']).' error ditemukan.', 422);
            }

            $responseScores = $result['scores'];
            $responseComposite = $result['composite'];
            if ($combinedResult) {
                $responseComposite = $combinedResult['composite'];
                foreach ($combinedResult['scores'] as $fk => $fVal) {
                    $responseScores[$fk] = ['normScore' => $fVal, 'scoreOn5' => round($fVal * 5, 2)];
                }
            }

            respond(true, [
                'submission_id'     => $submissionId,
                'period_id'         => $periodId,
                'scores'            => $responseScores,
                'composite'         => $responseComposite,
                'warnings'          => $result['warnings'],
                'evaluation_status' => $combinedResult ? 'published' : 'incomplete',
                'evaluation_result' => $combinedResult,
            ], $combinedResult ? 'Evaluasi gabungan berhasil diperbarui.' : 'Jawaban tersimpan. Menunggu Owner dan minimal satu Pegawai.');
        })(),

        // ── GET /api.php?action=submission_status ─────────────
        $action === 'submission_status' && $method === 'GET' => (function () {
            $auth = currentUser();
            $ownerId = resolveOwnerId($auth);
            if ($ownerId <= 0) {
                respond(true, ['has_submitted' => false, 'submission' => null, 'period' => null]);
            }
            $period = createOrGetPeriod($ownerId, (int)$auth['user_id']);
            $periodId = (int)$period['id'];
            $periodCount = (int)(DB::fetchOne('SELECT COUNT(*) AS cnt FROM evaluation_periods WHERE owner_id = ?', [$ownerId])['cnt'] ?? 1);
            $sub = DB::fetchOne(
                'SELECT id, status, submitted_at, period_id FROM submissions
                 WHERE user_id = ? AND (period_id = ?' . ($periodCount <= 1 ? ' OR period_id IS NULL' : '') . ')
                 ORDER BY id DESC LIMIT 1',
                [$auth['user_id'], $periodId]
            );
            respond(true, [
                'has_submitted' => (bool)$sub,
                'submission'    => $sub,
                'period'        => $period,
            ], 'Status evaluasi berhasil diambil.');
        })(),

        // ── POST /api.php?action=resend_evaluation_email ──────
        $action === 'resend_evaluation_email' && $method === 'POST' => (function () {
            $auth = currentUser();
            $userId = (int)$auth['user_id'];
            $userEmail = strtolower(trim((string)($auth['email'] ?? '')));
            if (!filter_var($userEmail, FILTER_VALIDATE_EMAIL)) {
                respond(false, null, 'Email akun tidak valid.', 422);
            }

            $ownerId = resolveOwnerId($auth);
            if ($ownerId <= 0) {
                respond(false, null, 'UMKM belum terhubung ke akun Anda.', 404);
            }
            $owner = DB::fetchOne('SELECT email, umkm_name, id_umkm, lokasi, sektor FROM users WHERE id = ?', [$ownerId]);
            if (!$owner) {
                respond(false, null, 'Data UMKM tidak ditemukan.', 404);
            }

            $period = createOrGetPeriod($ownerId, $userId);
            $periodId = (int)$period['id'];

            // Prioritaskan hasil gabungan periode aktif / terbaru
            $published = DB::fetchOne(
                'SELECT r.*, p.period_name
                   FROM evaluation_results r
                   JOIN evaluation_periods p ON p.id = r.period_id
                  WHERE r.owner_id = ? AND r.status = "published" AND r.period_id = ?
                  ORDER BY r.id DESC LIMIT 1',
                [$ownerId, $periodId]
            );
            if (!$published) {
                $published = DB::fetchOne(
                    'SELECT r.*, p.period_name
                       FROM evaluation_results r
                       JOIN evaluation_periods p ON p.id = r.period_id
                      WHERE r.owner_id = ? AND r.status = "published"
                      ORDER BY r.id DESC LIMIT 1',
                    [$ownerId]
                );
            }

            $isPreliminary = false;
            if ($published) {
                $fRows = DB::fetchAll(
                    'SELECT factor_key, factor_score FROM result_factor_scores WHERE result_id = ?',
                    [(int)$published['id']]
                );
                $factorScores = ['INS' => null, 'OV' => null, 'LDI' => null, 'WEQ' => null, 'OPS' => null, 'ECT' => null];
                foreach ($fRows as $fr) {
                    $fk = strtoupper((string)$fr['factor_key']);
                    $factorScores[$fk] = round((float)$fr['factor_score'] * 5, 2);
                }
                $recipients = collectPeriodRecipients($ownerId, (int)$published['period_id']);
                if (!in_array($userEmail, $recipients, true)) {
                    array_unshift($recipients, $userEmail);
                }
                $payload = [
                    'email'            => $userEmail,
                    'recipients'       => $recipients,
                    'umkm_name'        => $owner['umkm_name'],
                    'id_umkm'          => $owner['id_umkm'] ?? '',
                    'lokasi'           => $owner['lokasi'] ?? '',
                    'sektor'           => $owner['sektor'] ?? '',
                    'period_name'      => $published['period_name'] ?? ($period['period_name'] ?? 'Evaluasi Terbaru'),
                    'score_on_5'       => round((float)$published['score_on_5'], 2),
                    'health_category'  => $published['health_category'],
                    'respondent_count' => (int)$published['respondent_count'],
                    'factor_scores'    => $factorScores,
                    'is_preliminary'   => false,
                ];
            } else {
                $sub = DB::fetchOne(
                    'SELECT s.*, COALESCE(p.period_name, ?) AS period_name
                       FROM submissions s
                       LEFT JOIN evaluation_periods p ON p.id = s.period_id
                      WHERE s.user_id = ? AND s.status IN ("submitted", "validated")
                      ORDER BY s.id DESC LIMIT 1',
                    [$period['period_name'] ?? 'Evaluasi Terbaru', $userId]
                );
                if (!$sub) {
                    respond(false, null, 'Belum ada data penilaian terakhir yang dapat dikirim ke email.', 404);
                }
                $isPreliminary = true;
                $factorScores = [];
                foreach (['INS', 'OV', 'LDI', 'WEQ', 'OPS', 'ECT'] as $fk) {
                    $col = 'score_' . strtolower($fk);
                    $factorScores[$fk] = $sub[$col] !== null ? round((float)$sub[$col] * 5, 2) : null;
                }
                $payload = [
                    'email'            => $userEmail,
                    'recipients'       => [$userEmail],
                    'umkm_name'        => $owner['umkm_name'],
                    'id_umkm'          => $owner['id_umkm'] ?? '',
                    'lokasi'           => $owner['lokasi'] ?? '',
                    'sektor'           => $owner['sektor'] ?? '',
                    'period_name'      => $sub['period_name'] ?? 'Evaluasi Terbaru',
                    'score_on_5'       => $sub['score_on_5'] !== null ? round((float)$sub['score_on_5'], 2) : null,
                    'health_category'  => $sub['health_category'] ?? 'Belum dievaluasi',
                    'respondent_count' => 1,
                    'factor_scores'    => $factorScores,
                    'is_preliminary'   => true,
                ];
            }

            $hook = sendEvaluationWebhook($payload);
            if (!$hook['ok']) {
                respond(false, [
                    'email'          => $userEmail,
                    'webhook_status' => $hook['status'],
                ], 'Gagal mengirim email laporan. Pastikan layanan webhook n8n aktif.', 502);
            }

            respond(true, [
                'email'          => $userEmail,
                'recipients'     => $payload['recipients'],
                'is_preliminary' => $isPreliminary,
                'score_on_5'     => $payload['score_on_5'],
                'health_category'=> $payload['health_category'],
            ], 'Laporan penilaian terakhir berhasil dikirim ke ' . $userEmail . '.');
        })(),

        // ── POST /api.php?action=create_period (owner only) ───
        $action === 'create_period' && $method === 'POST' => (function () {
            $auth = currentUser();
            if ($auth['role'] !== 'owner') respond(false, null, 'Akses hanya untuk Owner.', 403);
            $body = bodyJson();
            $name = trim((string)($body['period_name'] ?? ''));
            if (!$name) respond(false, null, 'Nama periode wajib diisi.', 422);
            if (mb_strlen($name) > 120) respond(false, null, 'Nama periode maksimal 120 karakter.', 422);

            $ownerId = (int)$auth['user_id'];
            $duplicate = DB::fetchOne('SELECT id FROM evaluation_periods WHERE owner_id = ? AND period_name = ?', [$ownerId, $name]);
            if ($duplicate) respond(false, null, 'Nama periode tersebut sudah digunakan. Gunakan nama periode yang berbeda.', 409);

            $minEmp = max(1, min(50, (int)($body['min_employee_responses'] ?? 1)));
            $pdo = DB::pdo();
            $pdo->beginTransaction();
            try {
                DB::exec("UPDATE evaluation_periods SET status='closed' WHERE owner_id = ? AND status IN ('open','published')", [$ownerId]);
                $newPeriodId = DB::execute(
                    "INSERT INTO evaluation_periods (owner_id, period_name, status, min_employee_responses, started_at, created_by)
                     VALUES (?, ?, 'open', ?, NOW(), ?)",
                    [$ownerId, $name, $minEmp, $ownerId]
                );
                $pdo->commit();
            } catch (Throwable $e) {
                if ($pdo->inTransaction()) $pdo->rollBack();
                throw $e;
            }
            respond(true, ['period_id' => $newPeriodId, 'period_name' => $name], 'Periode baru berhasil dibuat. Periode sebelumnya dikunci dan riwayatnya tetap tersimpan.');
        })(),

        // ── GET /api.php?action=periods ───────────────────────
        $action === 'periods' && $method === 'GET' => (function () {
            $auth = currentUser();
            $ownerId = resolveOwnerId($auth);
            $rows = $ownerId > 0
                ? DB::fetchAll('SELECT * FROM evaluation_periods WHERE owner_id = ? ORDER BY id DESC', [$ownerId])
                : [];
            respond(true, $rows, 'Daftar periode.');
        })(),

        // ── GET /api.php?action=period_history ────────────────
        $action === 'period_history' && $method === 'GET' => (function () {
            $auth = currentUser();
            $ownerId = resolveOwnerId($auth);
            if ($ownerId <= 0) respond(true, [], 'Belum ada riwayat evaluasi.');
            createOrGetPeriod($ownerId, (int)$auth['user_id']);
            $rows = DB::fetchAll(
                "SELECT p.id AS period_id, p.period_name, p.status AS period_status, p.started_at, p.created_at,
                        r.id AS result_id, r.score_on_5, r.health_category, r.respondent_count, r.status AS result_status,
                        r.calculated_at, r.published_at,
                        (SELECT COUNT(*) FROM submissions s WHERE s.period_id = p.id AND (s.validation_pass = 1 OR s.role = 'employee')) AS valid_submissions
                 FROM evaluation_periods p
                 LEFT JOIN evaluation_results r ON r.period_id = p.id AND r.owner_id = p.owner_id
                 WHERE p.owner_id = ? ORDER BY p.id DESC",
                [$ownerId]
            );
            foreach ($rows as &$row) {
                $row['period_id'] = (int)$row['period_id'];
                $row['valid_submissions'] = (int)$row['valid_submissions'];
                $row['score_on_5'] = $row['score_on_5'] === null ? null : (float)$row['score_on_5'];
                $row['factor_scores'] = [];
                if (!empty($row['result_id'])) {
                    $factors = DB::fetchAll(
                        'SELECT factor_key, factor_score, respondent_count FROM result_factor_scores WHERE result_id = ?',
                        [(int)$row['result_id']]
                    );
                    foreach ($factors as $f) {
                        $row['factor_scores'][strtoupper((string)$f['factor_key'])] = [
                            'score_on_5' => round((float)$f['factor_score'] * 5, 2),
                            'respondent_count' => (int)$f['respondent_count']
                        ];
                    }
                }
            }
            unset($row);
            respond(true, $rows, 'Riwayat evaluasi berhasil diambil.');
        })(),

        // ── POST /api.php?action=close_period (owner only) ────
        $action === 'close_period' && $method === 'POST' => (function () {
            $auth = currentUser();
            if ($auth['role'] !== 'owner') respond(false, null, 'Akses hanya untuk Owner.', 403);
            $body = bodyJson();
            $periodId = (int)($body['period_id'] ?? 0);
            if ($periodId < 1) respond(false, null, 'ID periode tidak valid.', 422);
            $ownerId = (int)$auth['user_id'];
            $period = DB::fetchOne('SELECT id, status FROM evaluation_periods WHERE id = ? AND owner_id = ?', [$periodId, $ownerId]);
            if (!$period) respond(false, null, 'Periode tidak ditemukan.', 404);
            if ($period['status'] === 'closed') {
                respond(true, ['period_id' => $periodId, 'status' => 'closed'], 'Periode sudah dikunci.');
            }
            DB::exec("UPDATE evaluation_periods SET status = 'closed' WHERE id = ? AND owner_id = ?", [$periodId, $ownerId]);
            respond(true, ['period_id' => $periodId, 'status' => 'closed'], 'Periode berhasil dikunci. Riwayat evaluasi tetap tersimpan.');
        })(),

        // ── GET /api.php?action=dashboard ─────────────────────
        $action === 'dashboard' && $method === 'GET' => (function () {
            requireAuth();
            $stats = DB::fetchOne(
                'SELECT
                   COUNT(*) AS total_umkm,
                   SUM(validation_pass = 1) AS total_valid,
                   ROUND(AVG(score_composite)*100, 1) AS avg_score_pct,
                   ROUND(MAX(score_composite)*5, 2) AS best_score,
                   ROUND(MIN(score_composite)*5, 2) AS worst_score,
                   SUM(score_composite >= 0.6) AS sehat_count
                 FROM submissions WHERE validation_pass = 1'
            );
            $factorAvg = factorAverages();
            $categoryCounts = DB::fetchAll(
                'SELECT health_category, COUNT(*) AS count FROM submissions
                 WHERE validation_pass = 1 GROUP BY health_category ORDER BY health_category'
            );
            foreach ($categoryCounts as &$category) $category['count'] = (int)$category['count'];
            unset($category);
            $factorStddev = DB::fetchOne(
                'SELECT STDDEV_POP(score_ins) AS stddev_ins, STDDEV_POP(score_ov) AS stddev_ov,
                        STDDEV_POP(score_ldi) AS stddev_ldi, STDDEV_POP(score_weq) AS stddev_weq,
                        STDDEV_POP(score_ops) AS stddev_ops, STDDEV_POP(score_ect) AS stddev_ect
                 FROM submissions WHERE validation_pass = 1'
            );
            foreach ($factorStddev as &$value) $value = $value === null ? null : (float)$value;
            unset($value);
            respond(true, ['stats'=>$stats, 'factor_averages'=>$factorAvg,
                'category_counts'=>$categoryCounts, 'factor_stddev'=>$factorStddev]);
        })(),

        // ── GET /api.php?action=umkm_list ─────────────────────
        $action === 'umkm_list' && $method === 'GET' => (function () {
            requireAuth();
            $limit  = integerParam($_GET['limit'] ?? PAGE_LIMIT_DEFAULT, 1, PAGE_LIMIT_MAX);
            $offset = integerParam($_GET['offset'] ?? 0, 0, PHP_INT_MAX);
            $search = '%'.($_GET['search'] ?? '').'%';

            $rows = DB::fetchAll(
                'SELECT s.id AS submission_id, u.umkm_name, u.lokasi, u.sektor, s.role,
                        s.score_ins, s.score_ov, s.score_ldi, s.score_weq, s.score_ops, s.score_ect,
                        s.score_composite, s.score_on_5, s.health_category, s.submitted_at, u.omzet
                 FROM submissions s
                 JOIN users u ON u.id = s.user_id
                 WHERE s.validation_pass = 1
                   AND (u.umkm_name LIKE ? OR u.lokasi LIKE ? OR u.sektor LIKE ?)
                 ORDER BY s.submitted_at ASC, s.id ASC
                 LIMIT ? OFFSET ?',
                [$search, $search, $search, $limit, $offset]
            );
            $total = DB::fetchOne(
                'SELECT COUNT(*) as cnt
                 FROM submissions s
                 JOIN users u ON u.id = s.user_id
                 WHERE s.validation_pass = 1
                   AND (u.umkm_name LIKE ? OR u.lokasi LIKE ? OR u.sektor LIKE ?)',
                [$search, $search, $search]
            );
            respond(true, ['rows'=>$rows, 'total'=>(int)($total['cnt']??0), 'limit'=>$limit, 'offset'=>$offset]);
        })(),

        // ── GET /api.php?action=umkm_owners ─────────────────────
                $action === 'umkm_owners' && $method === 'GET' => (function () {
                    // Public endpoint - tidak butuh auth
                    $rows = DB::fetchAll(
                        'SELECT id, umkm_name, id_umkm, lokasi, sektor FROM users WHERE role = "owner" AND is_active = 1 ORDER BY umkm_name ASC, id ASC'
                    );
                    foreach ($rows as &$row) {
                        $row['id'] = (int)$row['id'];
                        $row['lokasi'] = $row['lokasi'] ?? '';
                        $row['sektor'] = $row['sektor'] ?? '';
                    }
                    unset($row);
                    respond(true, ['rows'=>$rows]);
                })(),

                // ── GET /api.php?action=umkm_detail ─────────────────────
                $action === 'umkm_detail' && $method === 'GET' => (function () {
                    // Public endpoint - tidak butuh auth
                    $umkm_name = trim($_GET['umkm_name'] ?? '');
                    if (!$umkm_name) {
                        respond(false, null, 'Parameter umkm_name wajib diisi.', 400);
                    }
                    $row = DB::fetchOne(
                        'SELECT id, umkm_name, email, lokasi, sektor, omzet, is_active, created_at, updated_at
                         FROM users WHERE role = "owner" AND LOWER(TRIM(umkm_name)) = LOWER(?)',
                        [$umkm_name]
                    );
                    if (!$row) {
                        respond(false, null, 'UMKM tidak ditemukan.', 404);
                    }
                    respond(true, $row);
                })(),

        // ── GET /api.php?action=my_summary ─────────────────────
        // Ringkasan "UMKM Saya": profil usaha + hasil evaluasi terbaru +
        // agregat 6 faktor gabungan Owner & Pegawai pada UMKM yang sama.
        $action === 'my_summary' && $method === 'GET' => (function () {
            $user = currentUser();

            // Tentukan cakupan UMKM: owner melihat seluruh submission UMKM-nya,
            // pegawai mewarisi cakupan owner-nya.
            $ownerId = $user['role'] === 'owner'
                ? (int)$user['user_id']
                : (int)($user['owner_id'] ?? 0);

            if ($ownerId <= 0) {
                respond(true, [
                    'umkm' => [
                        'umkm_name' => $user['umkm_name'],
                        'id_umkm'   => $user['id_umkm'] ?? null,
                        'lokasi'    => $user['lokasi'] ?? null,
                        'sektor'    => $user['sektor'] ?? null,
                        'role'      => $user['role'],
                    ],
                    'latest'    => null,
                    'aggregate' => null,
                    'members'   => [],
                    'counts'    => ['total' => 0, 'owner' => 0, 'employee' => 0],
                ]);
            }

            $owner = DB::fetchOne(
                'SELECT id, umkm_name, id_umkm, lokasi, sektor, email
                 FROM users WHERE id = ? AND role = "owner" AND is_active = 1',
                [$ownerId]
            );

            // Semua user (owner + pegawai) dalam UMKM ini
            $memberRows = DB::fetchAll(
                'SELECT id, email, role FROM users
                 WHERE (id = ? OR owner_id = ?) AND is_active = 1
                 ORDER BY role ASC, id ASC',
                [$ownerId, $ownerId]
            );
            $memberIds = array_map(fn($r) => (int)$r['id'], $memberRows);
            $memberIds = array_values(array_unique($memberIds));

            $latest = null;
            $aggregate = null;
            $counts = ['total' => 0, 'owner' => 0, 'employee' => 0];

            if ($memberIds) {
                $placeholders = implode(',', array_fill(0, count($memberIds), '?'));

                // Hitung submission per peran
                $countRows = DB::fetchAll(
                    "SELECT role, COUNT(*) AS cnt FROM submissions
                     WHERE user_id IN ($placeholders) AND validation_pass = 1
                     GROUP BY role",
                    $memberIds
                );
                foreach ($countRows as $row) {
                    $counts[$row['role']] = (int)$row['cnt'];
                    $counts['total'] += (int)$row['cnt'];
                }

                // Evaluasi terbaru: prioritaskan hasil gabungan periode (published),
                // lalu submission tervalidasi, lalu submission terbaru yang sudah dikirim tim.
                $publishedLatest = DB::fetchOne(
                    'SELECT r.id AS result_id, r.score_composite, r.score_on_5, r.health_category,
                            COALESCE(r.published_at, r.calculated_at) AS submitted_at
                     FROM evaluation_results r
                     WHERE r.owner_id = ? AND r.status = "published"
                     ORDER BY r.id DESC LIMIT 1',
                    [$ownerId]
                );

                $latest = DB::fetchOne(
                    "SELECT s.id AS submission_id, s.user_id, s.role, u.umkm_name, u.lokasi, u.sektor,
                            s.score_ins, s.score_ov, s.score_ldi, s.score_weq, s.score_ops, s.score_ect,
                            s.score_composite, s.score_on_5, s.health_category, s.submitted_at
                     FROM submissions s
                     JOIN users u ON u.id = s.user_id
                     WHERE s.user_id IN ($placeholders) AND s.validation_pass = 1
                     ORDER BY s.submitted_at DESC, s.id DESC
                     LIMIT 1",
                    $memberIds
                );
                if ($publishedLatest) {
                    if (!$latest) $latest = [];
                    $latest['score_composite'] = $publishedLatest['score_composite'];
                    $latest['score_on_5']      = $publishedLatest['score_on_5'];
                    $latest['health_category'] = $publishedLatest['health_category'];
                    $latest['submitted_at']    = $publishedLatest['submitted_at'] ?? ($latest['submitted_at'] ?? null);
                } elseif (!$latest) {
                    $latest = DB::fetchOne(
                        "SELECT s.id AS submission_id, s.user_id, s.role, u.umkm_name, u.lokasi, u.sektor,
                                s.score_ins, s.score_ov, s.score_ldi, s.score_weq, s.score_ops, s.score_ect,
                                s.score_composite, s.score_on_5, s.health_category, s.submitted_at
                         FROM submissions s
                         JOIN users u ON u.id = s.user_id
                         WHERE s.user_id IN ($placeholders) AND s.status IN ('submitted', 'validated')
                         ORDER BY s.submitted_at DESC, s.id DESC
                         LIMIT 1",
                        $memberIds
                    );
                }

                // Agregat rata-rata 6 faktor gabungan
                $aggregate = DB::fetchOne(
                    "SELECT COUNT(*) AS n,
                            ROUND(AVG(score_ins)*5, 2) AS avg_ins,
                            ROUND(AVG(score_ov)*5, 2)  AS avg_ov,
                            ROUND(AVG(score_ldi)*5, 2) AS avg_ldi,
                            ROUND(AVG(score_weq)*5, 2) AS avg_weq,
                            ROUND(AVG(score_ops)*5, 2) AS avg_ops,
                            ROUND(AVG(score_ect)*5, 2) AS avg_ect,
                            ROUND(AVG(score_composite)*5, 2) AS avg_score
                     FROM submissions
                     WHERE user_id IN ($placeholders) AND validation_pass = 1",
                    $memberIds
                );
                if (!$aggregate || (int)($aggregate['n'] ?? 0) === 0) {
                    $aggregate = DB::fetchOne(
                        "SELECT COUNT(*) AS n,
                                ROUND(AVG(score_ins)*5, 2) AS avg_ins,
                                ROUND(AVG(score_ov)*5, 2)  AS avg_ov,
                                ROUND(AVG(score_ldi)*5, 2) AS avg_ldi,
                                ROUND(AVG(score_weq)*5, 2) AS avg_weq,
                                ROUND(AVG(score_ops)*5, 2) AS avg_ops,
                                ROUND(AVG(score_ect)*5, 2) AS avg_ect,
                                ROUND(AVG(score_composite)*5, 2) AS avg_score
                         FROM submissions
                         WHERE user_id IN ($placeholders) AND status IN ('submitted', 'validated')",
                        $memberIds
                    );
                }
                if ($aggregate && $aggregate['n'] !== null && (int)$aggregate['n'] > 0) {
                    $aggregate['n'] = (int)$aggregate['n'];
                } else {
                    $aggregate = null;
                }
            }

            respond(true, [
                'umkm' => [
                    'umkm_name' => $owner['umkm_name'] ?? $user['umkm_name'],
                    'id_umkm'   => $owner['id_umkm'] ?? ($user['id_umkm'] ?? null),
                    'lokasi'    => $owner['lokasi'] ?? ($user['lokasi'] ?? null),
                    'sektor'    => $owner['sektor'] ?? ($user['sektor'] ?? null),
                    'role'      => $user['role'],
                    'owner_id'  => $ownerId,
                ],
                'latest'    => $latest,
                'aggregate' => $aggregate,
                'members'   => $memberRows,
                'counts'    => $counts,
            ]);
        })(),

        // ── GET /api.php?action=my_umkm ───────────────────────
        $action === 'my_umkm' && $method === 'GET' => (function () {
            $user = currentUser();
            $ownerId = resolveOwnerId($user);
            if ($ownerId <= 0) {
                respond(true, [
                    'umkm' => [
                        'id' => null,
                        'umkm_name' => $user['umkm_name'],
                        'id_umkm' => $user['id_umkm'] ?? null,
                        'lokasi' => $user['lokasi'] ?? null,
                        'sektor' => $user['sektor'] ?? null,
                    ],
                    'members' => [],
                    'latest_result' => null,
                    'factor_scores' => [],
                    'current_period' => null,
                    'owner_submission' => null,
                    'owner_has_submitted' => false,
                    'completion' => ['submitted_accounts' => 0, 'active_accounts' => 0, 'required_employee_responses' => 1],
                ], 'Data UMKM berhasil diambil.');
            }

            $owner = DB::fetchOne(
                'SELECT id, umkm_name, id_umkm, lokasi, sektor, email, omzet
                 FROM users WHERE id = ? AND role = "owner" AND is_active = 1',
                [$ownerId]
            );
            $period = createOrGetPeriod($ownerId, (int)$user['user_id']);
            $periodId = (int)$period['id'];
            $periodCount = (int)(DB::fetchOne('SELECT COUNT(*) AS cnt FROM evaluation_periods WHERE owner_id = ?', [$ownerId])['cnt'] ?? 1);

            $members = DB::fetchAll(
                'SELECT id, email, role, is_active, created_at
                 FROM users
                 WHERE (id = ? OR owner_id = ?)
                 ORDER BY FIELD(role, "owner", "employee"), id',
                [$ownerId, $ownerId]
            );
            foreach ($members as &$member) {
                $member['has_submitted'] = false;
                $member['submission_id'] = null;
                $member['submission_status'] = 'not_submitted';
                $member['validation_pass'] = 0;
                $sub = DB::fetchOne(
                    'SELECT id, status, validation_pass, submitted_at, validated_at
                     FROM submissions
                     WHERE user_id = ? AND (period_id = ?' . ($periodCount <= 1 ? ' OR period_id IS NULL' : '') . ')
                     ORDER BY id DESC LIMIT 1',
                    [(int)$member['id'], $periodId]
                );
                if ($sub) {
                    $member['has_submitted'] = true;
                    $member['submission_id'] = (int)$sub['id'];
                    $member['submission_status'] = (string)$sub['status'];
                    $member['validation_pass'] = (int)$sub['validation_pass'];
                    $member['submitted_at'] = $sub['submitted_at'];
                    $member['validated_at'] = $sub['validated_at'];
                }
                $member['is_validated'] = (
                    $member['has_submitted'] &&
                    in_array($member['submission_status'], ['validated', 'submitted'], true) &&
                    ($member['role'] === 'employee' || (int)$member['validation_pass'] === 1)
                );
            }
            unset($member);

            $ownerSub = DB::fetchOne(
                'SELECT s.* FROM submissions s
                 WHERE s.user_id = ? AND s.role = "owner" AND (s.period_id = ?' . ($periodCount <= 1 ? ' OR s.period_id IS NULL' : '') . ')
                 ORDER BY s.id DESC LIMIT 1',
                [$ownerId, $periodId]
            );
            $ownerHasSubmitted = (bool)($ownerSub && (int)($ownerSub['validation_pass'] ?? 0) === 1);

            $latestResult = DB::fetchOne(
                'SELECT r.*, p.period_name
                 FROM evaluation_results r
                 JOIN evaluation_periods p ON p.id = r.period_id
                 WHERE r.owner_id = ?
                 ORDER BY r.id DESC LIMIT 1',
                [$ownerId]
            );

            $factorScores = [];
            if ($latestResult) {
                $fRows = DB::fetchAll(
                    'SELECT factor_key, factor_score, respondent_count FROM result_factor_scores WHERE result_id = ?',
                    [(int)$latestResult['id']]
                );
                foreach ($fRows as $fr) {
                    $fk = strtoupper((string)$fr['factor_key']);
                    $factorScores[$fk] = [
                        'factor_score' => round((float)$fr['factor_score'] * 5, 2),
                        'respondent_count' => (int)$fr['respondent_count'],
                    ];
                }
            } elseif ($ownerSub && (int)$ownerSub['validation_pass'] === 1) {
                foreach (['INS', 'OV', 'LDI', 'WEQ', 'OPS', 'ECT'] as $fk) {
                    $col = 'score_' . strtolower($fk);
                    if ($ownerSub[$col] !== null) {
                        $factorScores[$fk] = [
                            'factor_score' => round((float)$ownerSub[$col] * 5, 2),
                            'respondent_count' => 1,
                        ];
                    }
                }
            }

            $activeEmpCount = count(array_filter($members, fn($m) => $m['role'] === 'employee' && (int)$m['is_active'] === 1));
            $doneEmpCount = count(array_filter($members, fn($m) => $m['role'] === 'employee' && (int)$m['is_active'] === 1 && $m['is_validated']));
            $submittedAccounts = $doneEmpCount + ($ownerHasSubmitted ? 1 : 0);
            $activeAccounts = $activeEmpCount + 1;

            respond(true, [
                'umkm'                => $owner ?: ['id' => $ownerId, 'umkm_name' => $user['umkm_name'], 'id_umkm' => $user['id_umkm'] ?? null, 'lokasi' => $user['lokasi'], 'sektor' => $user['sektor']],
                'members'             => $members,
                'latest_result'       => $latestResult,
                'factor_scores'       => $factorScores,
                'current_period'      => $period,
                'owner_submission'    => $ownerSub,
                'owner_has_submitted' => $ownerHasSubmitted,
                'completion'          => [
                    'submitted_accounts'          => $submittedAccounts,
                    'active_accounts'             => $activeAccounts,
                    'required_employee_responses' => (int)($period['min_employee_responses'] ?? 1),
                ],
            ], 'Data UMKM berhasil diambil.');
        })(),

        // ── GET /api.php?action=my_result ─────────────────────
        $action === 'my_result' && $method === 'GET' => (function () {
            $auth = currentUser();
            $ownerId = resolveOwnerId($auth);
            $rows = $ownerId > 0
                ? DB::fetchAll(
                    'SELECT r.*, p.period_name
                     FROM evaluation_results r
                     JOIN evaluation_periods p ON p.id = r.period_id
                     WHERE r.owner_id = ?
                     ORDER BY r.id DESC',
                    [$ownerId]
                )
                : [];
            respond(true, $rows, 'Riwayat hasil evaluasi.');
        })(),

        // ── GET /api.php?action=leaderboard ───────────────────
        $action === 'leaderboard' && $method === 'GET' => (function () {
            $auth = currentUser();
            $currentOwnerId = resolveOwnerId($auth);

            $owners = DB::fetchAll(
                'SELECT id, umkm_name, id_umkm, lokasi, sektor, omzet
                 FROM users
                 WHERE role = "owner" AND is_active = 1
                 ORDER BY umkm_name ASC, id ASC'
            );

            $factorLabels = [
                'INS' => 'Sumber Daya Kelembagaan',
                'OV'  => 'Nilai Organisasi',
                'LDI' => 'Keterlibatan Kepemimpinan',
                'WEQ' => 'Kualitas Lingkungan Kerja',
                'OPS' => 'Stabilitas Operasional',
                'ECT' => 'Konektivitas Ekonomi',
            ];

            $latestPeriodName = null;
            $rows = [];
            foreach ($owners as $o) {
                $oid = (int)$o['id'];
                $res = DB::fetchOne(
                    'SELECT r.id AS result_id, r.score_on_5, r.health_category, r.respondent_count, r.calculated_at, p.period_name
                     FROM evaluation_results r
                     JOIN evaluation_periods p ON p.id = r.period_id
                     WHERE r.owner_id = ? AND r.status = "published"
                     ORDER BY r.id DESC LIMIT 1',
                    [$oid]
                );

                $factorScores = [];
                $scoreOn5 = null;
                $category = null;
                $respondentCount = 0;
                $calcAt = null;
                $pName = null;

                if ($res) {
                    $scoreOn5 = $res['score_on_5'] === null ? null : (float)$res['score_on_5'];
                    $category = $res['health_category'];
                    $respondentCount = (int)$res['respondent_count'];
                    $calcAt = $res['calculated_at'];
                    $pName = $res['period_name'];
                    if ($latestPeriodName === null && $pName) $latestPeriodName = $pName;
                    $fRows = DB::fetchAll(
                        'SELECT factor_key, factor_score FROM result_factor_scores WHERE result_id = ?',
                        [(int)$res['result_id']]
                    );
                    foreach ($fRows as $fr) {
                        $factorScores[strtoupper((string)$fr['factor_key'])] = round((float)$fr['factor_score'] * 5, 2);
                    }
                } else {
                    // Fallback ke submission tervalidasi milik owner jika belum ada evaluation_results
                    $sub = DB::fetchOne(
                        'SELECT score_ins, score_ov, score_ldi, score_weq, score_ops, score_ect, score_on_5, health_category, submitted_at
                         FROM submissions
                         WHERE user_id = ? AND role = "owner" AND validation_pass = 1
                         ORDER BY id DESC LIMIT 1',
                        [$oid]
                    );
                    if ($sub) {
                        $scoreOn5 = $sub['score_on_5'] === null ? null : (float)$sub['score_on_5'];
                        $category = $sub['health_category'];
                        $respondentCount = 1;
                        $calcAt = $sub['submitted_at'];
                        foreach (['INS', 'OV', 'LDI', 'WEQ', 'OPS', 'ECT'] as $fk) {
                            $col = 'score_' . strtolower($fk);
                            if ($sub[$col] !== null) $factorScores[$fk] = round((float)$sub[$col] * 5, 2);
                        }
                    }
                }

                $lowestKey = null;
                $lowestVal = null;
                foreach ($factorScores as $k => $v) {
                    if ($lowestVal === null || $v < $lowestVal) {
                        $lowestKey = $k;
                        $lowestVal = $v;
                    }
                }

                $rows[] = [
                    'umkm_id'            => $oid,
                    'id_umkm'            => $o['id_umkm'],
                    'umkm_name'          => $o['umkm_name'],
                    'lokasi'             => $o['lokasi'] ?? '-',
                    'sektor'             => $o['sektor'] ?? '-',
                    'score_on_5'         => $scoreOn5,
                    'health_category'    => $category,
                    'respondent_count'   => $respondentCount,
                    'calculated_at'      => $calcAt,
                    'period_name'        => $pName,
                    'is_current_umkm'    => $oid === $currentOwnerId,
                    'factor_scores'      => $factorScores,
                    'lowest_factor'      => $lowestKey,
                    'lowest_factor_name' => $lowestKey ? ($factorLabels[$lowestKey] ?? $lowestKey) : null,
                ];
            }

            usort($rows, static function ($a, $b) {
                $sa = $a['score_on_5'];
                $sb = $b['score_on_5'];
                if ($sa === null && $sb === null) return strcasecmp((string)$a['umkm_name'], (string)$b['umkm_name']);
                if ($sa === null) return 1;
                if ($sb === null) return -1;
                if (abs($sb - $sa) > 0.00001) return $sb <=> $sa;
                return strcasecmp((string)$a['umkm_name'], (string)$b['umkm_name']);
            });

            $rankedTotal = 0;
            $rank = 0;
            $prevScore = null;
            $currentRank = null;
            foreach ($rows as &$row) {
                if ($row['score_on_5'] === null) {
                    $row['rank'] = null;
                    continue;
                }
                $rankedTotal++;
                if ($prevScore === null || abs($row['score_on_5'] - $prevScore) > 0.00001) {
                    $rank = $rankedTotal;
                }
                $row['rank'] = $rank;
                if ($row['is_current_umkm']) $currentRank = $rank;
                $prevScore = $row['score_on_5'];
            }
            unset($row);

            respond(true, [
                'period_name'     => $latestPeriodName,
                'rows'            => $rows,
                'total'           => count($rows),
                'ranked_total'    => $rankedTotal,
                'current_umkm_id' => $currentOwnerId,
                'current_rank'    => $currentRank,
            ], 'Peringkat UMKM berhasil diambil.');
        })(),

        // ── GET /api.php?action=factor_averages ───────────────
        $action === 'factor_averages' && $method === 'GET' => (function () {
            requireAuth();
            respond(true, factorAverages());
        })(),

        // ── POST /api.php?action=create_invite (owner only) ────────
        $action === 'create_invite' && $method === 'POST' => (function () {
            $user = currentUser();
            if ($user['role'] !== 'owner') respond(false, null, 'Hanya Owner yang dapat membuat kode undangan.', 403);

            $body = bodyJson();
            $lifetime = (int)($body['lifetime_days'] ?? 7);
            if (!in_array($lifetime, [1, 3, 7, 14, 30], true)) {
                respond(false, null, 'Masa berlaku harus 1, 3, 7, 14, atau 30 hari.', 400);
            }
            $invitedEmail = is_string($body['invited_email'] ?? null) ? strtolower(trim($body['invited_email'])) : null;
            if ($invitedEmail !== null && $invitedEmail !== '' && !filter_var($invitedEmail, FILTER_VALIDATE_EMAIL)) {
                respond(false, null, 'Format email undangan tidak valid.', 400);
            }

            $CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // bebas O/I/0/1
            $inviteCode = null;
            do {
                $suffix = '';
                for ($i = 0; $i < 5; $i++) {
                    $suffix .= $CODE_ALPHABET[random_int(0, strlen($CODE_ALPHABET) - 1)];
                }
                $candidate = 'NUSA-' . $suffix;
                $exists = DB::fetchOne('SELECT id FROM invites WHERE invite_code = ? AND status = "aktif"', [$candidate]);
                if (!$exists) { $inviteCode = $candidate; break; }
            } while (true);

            $expiresAt = date('Y-m-d H:i:s', time() + $lifetime * 86400);
            $id = DB::execute(
                'INSERT INTO invites (owner_id, invite_code, invited_email, status, expires_at)
                 VALUES (?, ?, ?, "aktif", ?)',
                [(int)$user['user_id'], $inviteCode, $invitedEmail ?: null, $expiresAt]
            );

            $owner = DB::fetchOne('SELECT umkm_name, id_umkm FROM users WHERE id = ? AND role = "owner"', [(int)$user['user_id']]);

            // ── Kirim email undangan ke n8n (fire-and-forget) ──
            $magicLink = APP_FRONTEND_URL . '?invite=' . urlencode($inviteCode) . '#register';
            $n8nInvitePayload = json_encode([
                'email'             => $invitedEmail,
                'nama_umkm'         => $owner['umkm_name'] ?? null,
                'kode_undangan'     => $inviteCode,
                'email_pengundang'  => $user['email'],
                'lifetime_days'     => $lifetime,
                'expires_at'        => $expiresAt,
                'magic_link'        => $magicLink,
            ]);
            $ch = curl_init(N8N_WEBHOOK_INVITE);
            curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
            curl_setopt($ch, CURLOPT_POST, true);
            curl_setopt($ch, CURLOPT_HTTPHEADER, ['Content-Type: application/json']);
            curl_setopt($ch, CURLOPT_POSTFIELDS, $n8nInvitePayload);
            curl_setopt($ch, CURLOPT_TIMEOUT, 10);
            curl_exec($ch);
            curl_close($ch);

            respond(true, [
                'id'            => $id,
                'invite_code'   => $inviteCode,
                'invited_email' => $invitedEmail ?: null,
                'expires_at'    => $expiresAt,
                'lifetime_days' => $lifetime,
                'umkm_name'     => $owner['umkm_name'] ?? null,
                'id_umkm'       => $owner['id_umkm'] ?? null,
            ], 'Kode undangan berhasil dibuat.');
        })(),

        // ── POST /api.php?action=revoke_invite (owner only) ────────
        $action === 'revoke_invite' && $method === 'POST' => (function () {
            $user = currentUser();
            if ($user['role'] !== 'owner') respond(false, null, 'Hanya Owner yang dapat mencabut kode undangan.', 403);
            $body = bodyJson();
            $id = (int)($body['invite_id'] ?? $body['invitation_id'] ?? 0);
            if ($id < 1) respond(false, null, 'ID undangan tidak valid.', 422);
            $invite = DB::fetchOne('SELECT id, status FROM invites WHERE id = ? AND owner_id = ?', [$id, (int)$user['user_id']]);
            if (!$invite) respond(false, null, 'Undangan tidak ditemukan.', 404);
            if ($invite['status'] === 'terpakai') respond(false, null, 'Undangan yang sudah digunakan tidak dapat dicabut.', 409);
            DB::exec('UPDATE invites SET status = "dicabut" WHERE id = ? AND owner_id = ?', [$id, (int)$user['user_id']]);
            respond(true, ['invite_id' => $id], 'Undangan berhasil dicabut.');
        })(),

        // ── POST /api.php?action=validate_invite (public) ───────────
        $action === 'validate_invite' && $method === 'POST' => (function () {
            $body = bodyJson();
            $code = is_string($body['invite_code'] ?? null) ? strtoupper(trim($body['invite_code'])) : '';
            if ($code === '') respond(false, null, 'Kode undangan wajib diisi.', 400);
            if (!preg_match('/^NUSA-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{5}$/', $code)) {
                respond(false, null, 'Format kode undangan tidak valid. Contoh: NUSA-XXXXX.', 422);
            }
            $rec = DB::fetchOne(
                'SELECT i.*, u.umkm_name, u.id_umkm FROM invites i
                 JOIN users u ON u.id = i.owner_id AND u.is_active = 1
                 WHERE i.invite_code = ?', [$code]);
            if (!$rec) respond(false, null, 'Kode undangan tidak ditemukan. Periksa kembali kodenya.', 404);
            if ($rec['status'] === 'dicabut') {
                respond(true, ['valid'=>false, 'reason'=>'Kode undangan telah dicabut oleh pemilik usaha.']);
            }
            if ($rec['status'] === 'terpakai') {
                respond(true, ['valid'=>false, 'reason'=>'Kode undangan sudah digunakan.']);
            }
            if ($rec['status'] === 'kedaluwarsa' || strtotime($rec['expires_at']) < time()) {
                DB::exec('UPDATE invites SET status="kedaluwarsa" WHERE id = ?', [$rec['id']]);
                respond(true, ['valid'=>false, 'reason'=>'Kode undangan sudah kedaluwarsa. Minta kode baru ke pemilik usaha.']);
            }
            respond(true, [
                'valid'         => true,
                'invite_code'   => $rec['invite_code'],
                'invited_email' => $rec['invited_email'] ?? null,
                'umkm_name'     => $rec['umkm_name'],
                'id_umkm'       => $rec['id_umkm'],
                'expires_at'    => $rec['expires_at'],
            ]);
        })(),

        // ── GET /api.php?action=list_invites (owner only) ───────────
        $action === 'list_invites' && $method === 'GET' => (function () {
            $user = currentUser();
            if ($user['role'] !== 'owner') respond(false, null, 'Hanya Owner yang dapat melihat riwayat undangan.', 403);
            $rows = DB::fetchAll(
                'SELECT i.id, i.invite_code, i.invited_email, i.status, i.expires_at, i.used_at, i.created_at,
                        e.email AS used_by_email
                 FROM invites i
                 LEFT JOIN users e ON e.id = i.used_by
                 WHERE i.owner_id = ?
                 ORDER BY i.created_at DESC LIMIT 50',
                [(int)$user['user_id']]
            );
            respond(true, ['rows' => $rows]);
        })(),

        // ── GET /api.php?action=reminder_periods (Modul 4: Cron node n8n) ───────────────
        $action === 'reminder_periods' && $method === 'GET' => (function () {
            // Public endpoint untuk n8n Cron node - tidak butuh auth
            // Cari periode evaluasi yang status=open, started_at > 30 hari lalu, BELUM punya evaluation_results
            $rows = DB::fetchAll(
                "SELECT ep.id AS period_id, ep.owner_id, ep.period_name, ep.started_at,
                        u.email AS owner_email, u.umkm_name, u.id_umkm,
                        DATEDIFF(NOW(), ep.started_at) AS days_since_started
                 FROM evaluation_periods ep
                 JOIN users u ON u.id = ep.owner_id
                 WHERE ep.status = 'open'
                   AND ep.started_at <= DATE_SUB(NOW(), INTERVAL 30 DAY)
                   AND NOT EXISTS (
                       SELECT 1 FROM evaluation_results er
                       WHERE er.owner_id = ep.owner_id AND er.period_id = ep.id
                   )
                 AND u.is_active = 1
                 ORDER BY ep.started_at ASC"
            );
            respond(true, ['periods' => $rows], 'Periode terlambat berhasil diambil.');
        })(),

        // ── GET /api.php?action=chat_context (AI Consultant) ───────────────
        $action === 'chat_context' && $method === 'GET' => (function () {
            $user = currentUser();
            $ownerId = resolveOwnerId($user);
            if ($ownerId <= 0) respond(false, null, 'Akun belum terhubung ke pemilik UMKM.', 403);

            // Profil UMKM
            $umkm = DB::fetchOne(
                'SELECT id, umkm_name, id_umkm, lokasi, sektor, omzet, email
                 FROM users WHERE id = ? AND role = "owner" AND is_active = 1',
                [$ownerId]
            );
            if (!$umkm) respond(false, null, 'Data UMKM tidak ditemukan.', 404);

            // Evaluasi terbaru (published)
            $latestResult = DB::fetchOne(
                'SELECT r.*, p.period_name
                 FROM evaluation_results r
                 JOIN evaluation_periods p ON p.id = r.period_id
                 WHERE r.owner_id = ? AND r.status = "published"
                 ORDER BY r.id DESC LIMIT 1',
                [$ownerId]
            );

            $latest = null;
            $factorScores = [];
            $healthCategory = null;
            $scoreOn5 = null;

            if ($latestResult) {
                $latest = [
                    'result_id'    => (int)$latestResult['id'],
                    'period_id'    => (int)$latestResult['period_id'],
                    'period_name'  => $latestResult['period_name'],
                    'score_on_5'   => $latestResult['score_on_5'] === null ? null : (float)$latestResult['score_on_5'],
                    'health_category' => $latestResult['health_category'],
                    'respondent_count' => (int)$latestResult['respondent_count'],
                    'calculated_at' => $latestResult['calculated_at'],
                ];
                $healthCategory = $latestResult['health_category'];
                $scoreOn5 = $latestResult['score_on_5'] === null ? null : (float)$latestResult['score_on_5'];
                $fRows = DB::fetchAll(
                    'SELECT factor_key, factor_score FROM result_factor_scores WHERE result_id = ?',
                    [(int)$latestResult['id']]
                );
                foreach ($fRows as $fr) {
                    $fk = strtoupper((string)$fr['factor_key']);
                    $factorScores[$fk] = round((float)$fr['factor_score'] * 5, 2);
                }
            } else {
                // Fallback ke submission owner tervalidasi
                $sub = DB::fetchOne(
                    'SELECT score_ins, score_ov, score_ldi, score_weq, score_ops, score_ect, score_on_5, health_category, submitted_at
                     FROM submissions
                     WHERE user_id = ? AND role = "owner" AND validation_pass = 1
                     ORDER BY id DESC LIMIT 1',
                    [$ownerId]
                );
                if ($sub) {
                    $scoreOn5 = $sub['score_on_5'] === null ? null : (float)$sub['score_on_5'];
                    $healthCategory = $sub['health_category'];
                    $latest = [
                        'result_id'    => null,
                        'period_id'    => null,
                        'period_name'  => 'Evaluasi Terakhir (Owner)',
                        'score_on_5'   => $scoreOn5,
                        'health_category' => $healthCategory,
                        'respondent_count' => 1,
                        'calculated_at' => $sub['submitted_at'],
                    ];
                    foreach (['INS', 'OV', 'LDI', 'WEQ', 'OPS', 'ECT'] as $fk) {
                        $col = 'score_' . strtolower($fk);
                        if ($sub[$col] !== null) {
                            $factorScores[$fk] = round((float)$sub[$col] * 5, 2);
                        }
                    }
                }
            }

            // History 6 bulan (evaluation_results)
            $history = DB::fetchAll(
                'SELECT r.score_on_5, r.health_category, r.calculated_at, p.period_name
                 FROM evaluation_results r
                 JOIN evaluation_periods p ON p.id = r.period_id
                 WHERE r.owner_id = ? AND r.status = "published"
                   AND r.calculated_at >= DATE_SUB(NOW(), INTERVAL 6 MONTH)
                 ORDER BY r.calculated_at ASC',
                [$ownerId]
            );
            foreach ($history as &$h) {
                $h['score_on_5'] = $h['score_on_5'] === null ? null : (float)$h['score_on_5'];
            }
            unset($h);

            // Benchmark dari cache (sektor + skala + klasifikasi)
            $skala = 'Mikro';
            if (!empty($umkm['omzet'])) {
                $omzet = (int)$umkm['omzet'];
                if ($omzet >= 500000000) $skala = 'Menengah';
                elseif ($omzet >= 300000000) $skala = 'Kecil';
            }
            $klasifikasi = $healthCategory ?? 'KURANG SEHAT';
            $sektor = $umkm['sektor'] ?? 'Umum';

            $benchmarks = DB::fetchAll(
                "SELECT * FROM benchmark_cache
                 WHERE sektor = ? AND skala = ?
                 ORDER BY FIELD(klasifikasi, 'SANGAT SEHAT', 'SEHAT', 'CUKUP SEHAT', 'KURANG SEHAT', 'SANGAT BAIK', 'BAIK', 'CUKUP', 'PERLU PERHATIAN')",
                [$sektor, $skala]
            );

            // Ambil riwayat chat terakhir (10 pesan)
            $chatHistory = DB::fetchAll(
                'SELECT role, content, DATE_FORMAT(created_at, "%Y-%m-%dT%H:%i:%s.%fZ") AS created_at
                 FROM conversation_log
                 WHERE umkm_id = ?
                 ORDER BY created_at DESC LIMIT 10',
                [$ownerId]
            );
            $chatHistory = array_reverse($chatHistory);

            respond(true, [
                'umkm' => [
                    'owner_id'   => $ownerId,
                    'umkm_name'  => $umkm['umkm_name'],
                    'id_umkm'    => $umkm['id_umkm'],
                    'sektor'     => $sektor,
                    'skala'      => $skala,
                    'lokasi'     => $umkm['lokasi'],
                    'omzet'      => $umkm['omzet'],
                    'email'      => $umkm['email'],
                ],
                'latest_evaluation' => $latest,
                'factor_scores'     => $factorScores,
                'health_category'   => $healthCategory,
                'score_on_5'        => $scoreOn5,
                'history'           => $history,
                'benchmarks'        => $benchmarks,
                'chat_history'      => $chatHistory,
            ], 'Konteks chat berhasil diambil.');
        })(),

        // ── POST /api.php?action=chat_log (AI Consultant) ──────────────────
        $action === 'chat_log' && $method === 'POST' => (function () {
            $user = currentUser();
            $ownerId = resolveOwnerId($user);
            if ($ownerId <= 0) respond(false, null, 'Akun belum terhubung ke pemilik UMKM.', 403);

            $body = bodyJson();
            $role = $body['role'] ?? '';          // 'user' | 'assistant'
            $content = trim((string)($body['content'] ?? ''));
            $conversationId = $body['conversation_id'] ?? null; // UUID string
            $tokensUsed = (int)($body['tokens_used'] ?? 0);

            if (!in_array($role, ['user', 'assistant'], true)) {
                respond(false, null, 'Role harus "user" atau "assistant".', 400);
            }
            if ($content === '') {
                respond(false, null, 'Konten pesan tidak boleh kosong.', 400);
            }

            if (!$conversationId || !preg_match('/^[0-9a-f-]{36}$/i', $conversationId)) {
                $conversationId = sprintf('%04x%04x-%04x-%04x-%04x-%04x%04x%04x',
                    random_int(0, 0xffff), random_int(0, 0xffff), random_int(0, 0xffff),
                    random_int(0, 0x0fff) | 0x4000, random_int(0, 0x3fff) | 0x8000,
                    random_int(0, 0xffff), random_int(0, 0xffff), random_int(0, 0xffff)
                );
            }

            DB::execute(
                'INSERT INTO conversation_log (umkm_id, conversation_id, role, content, tokens_used)
                 VALUES (?, ?, ?, ?, ?)',
                [$ownerId, $conversationId, $role, $content, $tokensUsed]
            );

            respond(true, ['conversation_id' => $conversationId], 'Pesan disimpan.');
        })(),

        // ── POST /api.php?action=compute_benchmark (Nightly Cron) ───────────
        $action === 'compute_benchmark' && $method === 'POST' => (function () {
            // Public endpoint untuk n8n Cron nightly - tidak butuh auth
            // Hitung benchmark anonim per sektor + skala + klasifikasi
            $rows = DB::fetchAll(
                "SELECT u.sektor,
                        CASE
                            WHEN u.omzet IS NULL OR u.omzet = 0 THEN 'Mikro'
                            WHEN u.omzet >= 500000000 THEN 'Menengah'
                            WHEN u.omzet >= 300000000 THEN 'Kecil'
                            ELSE 'Mikro'
                        END AS skala,
                        s.health_category AS klasifikasi,
                        s.score_composite,
                        s.score_ins, s.score_ov, s.score_ldi, s.score_weq, s.score_ops, s.score_ect
                 FROM submissions s
                 JOIN users u ON u.id = s.user_id
                 WHERE s.validation_pass = 1
                   AND u.role = 'owner'
                   AND u.is_active = 1
                   AND u.sektor IS NOT NULL AND u.sektor != ''
                   AND s.health_category IS NOT NULL"
            );

            if (!$rows) {
                respond(true, ['computed' => 0, 'message' => 'Tidak ada data valid untuk benchmark.']);
            }

            // Group by sektor + skala + klasifikasi
            $groups = [];
            foreach ($rows as $r) {
                $key = $r['sektor'] . '|' . $r['skala'] . '|' . $r['klasifikasi'];
                if (!isset($groups[$key])) {
                    $groups[$key] = [
                        'sektor' => $r['sektor'],
                        'skala' => $r['skala'],
                        'klasifikasi' => $r['klasifikasi'],
                        'scores' => [],
                        'factors' => ['INS'=>[], 'OV'=>[], 'LDI'=>[], 'WEQ'=>[], 'OPS'=>[], 'ECT'=>[]],
                    ];
                }
                $groups[$key]['scores'][] = (float)$r['score_composite'];
                foreach (['INS','OV','LDI','WEQ','OPS','ECT'] as $fk) {
                    $col = 'score_' . strtolower($fk);
                    if ($r[$col] !== null) {
                        $groups[$key]['factors'][$fk][] = (float)$r[$col];
                    }
                }
            }

            $computed = 0;
            foreach ($groups as $g) {
                $avgComposite = array_sum($g['scores']) / count($g['scores']);
                $avgSkorTotal = round($avgComposite * 5, 2);

                // Top & bottom factors
                $factorAvgs = [];
                foreach ($g['factors'] as $fk => $vals) {
                    if ($vals) {
                        $factorAvgs[$fk] = array_sum($vals) / count($vals);
                    }
                }
                arsort($factorAvgs);
                $top = array_slice($factorAvgs, 0, 3, true);
                $bottom = array_slice(array_reverse($factorAvgs, true), 0, 3, true);

                $topFactors = [];
                foreach ($top as $fk => $avg) {
                    $topFactors[] = ['factor' => $fk, 'avg' => round($avg * 5, 2)];
                }
                $bottomFactors = [];
                foreach ($bottom as $fk => $avg) {
                    $bottomFactors[] = ['factor' => $fk, 'avg' => round($avg * 5, 2)];
                }

                DB::exec(
                    "INSERT INTO benchmark_cache (sektor, skala, klasifikasi, avg_skor_total, top_factors, bottom_factors, sample_count, computed_at)
                     VALUES (?, ?, ?, ?, ?, ?, ?, NOW())
                     ON DUPLICATE KEY UPDATE
                        avg_skor_total = VALUES(avg_skor_total),
                        top_factors = VALUES(top_factors),
                        bottom_factors = VALUES(bottom_factors),
                        sample_count = VALUES(sample_count),
                        computed_at = NOW()",
                    [$g['sektor'], $g['skala'], $g['klasifikasi'], $avgSkorTotal, json_encode($topFactors), json_encode($bottomFactors), count($g['scores'])]
                );
                $computed++;
            }

            respond(true, ['computed' => $computed, 'groups' => array_keys($groups)], "Benchmark cache diperbarui ($computed grup).");
        })(),

        // ── POST /api.php?action=ai_chat (AI Consultant via Hermes) ─────────
        $action === 'ai_chat' && $method === 'POST' => (function () {
            $user = currentUser();
            $ownerId = resolveOwnerId($user);
            if ($ownerId <= 0) respond(false, null, 'Akun belum terhubung ke pemilik UMKM.', 403);

            $body = bodyJson();
            $message = trim((string)($body['message'] ?? ''));
            $conversationId = $body['conversation_id'] ?? null;
            if ($message === '') {
                respond(false, null, 'Pesan tidak boleh kosong.', 400);
            }

            // ── Ambil konteks UMKM (mirip chat_context) ──────────────────────
            $umkm = DB::fetchOne(
                'SELECT id, umkm_name, id_umkm, lokasi, sektor, omzet, email
                 FROM users WHERE id = ? AND role = "owner" AND is_active = 1',
                [$ownerId]
            );
            if (!$umkm) respond(false, null, 'Data UMKM tidak ditemukan.', 404);

            $latestResult = DB::fetchOne(
                'SELECT r.*, p.period_name
                 FROM evaluation_results r
                 JOIN evaluation_periods p ON p.id = r.period_id
                 WHERE r.owner_id = ? AND r.status = "published"
                 ORDER BY r.id DESC LIMIT 1',
                [$ownerId]
            );

            $latest = null;
            $factorScores = [];
            $healthCategory = null;
            $scoreOn5 = null;

            if ($latestResult) {
                $latest = [
                    'period_name'  => $latestResult['period_name'],
                    'score_on_5'   => $latestResult['score_on_5'] === null ? null : (float)$latestResult['score_on_5'],
                    'health_category' => $latestResult['health_category'],
                    'respondent_count' => (int)$latestResult['respondent_count'],
                ];
                $healthCategory = $latestResult['health_category'];
                $scoreOn5 = $latestResult['score_on_5'] === null ? null : (float)$latestResult['score_on_5'];
                $fRows = DB::fetchAll(
                    'SELECT factor_key, factor_score FROM result_factor_scores WHERE result_id = ?',
                    [(int)$latestResult['id']]
                );
                foreach ($fRows as $fr) {
                    $fk = strtoupper((string)$fr['factor_key']);
                    $factorScores[$fk] = round((float)$fr['factor_score'] * 5, 2);
                }
            } else {
                $sub = DB::fetchOne(
                    'SELECT score_ins, score_ov, score_ldi, score_weq, score_ops, score_ect, score_on_5, health_category
                     FROM submissions
                     WHERE user_id = ? AND role = "owner" AND validation_pass = 1
                     ORDER BY id DESC LIMIT 1',
                    [$ownerId]
                );
                if ($sub) {
                    $scoreOn5 = $sub['score_on_5'] === null ? null : (float)$sub['score_on_5'];
                    $healthCategory = $sub['health_category'];
                    $latest = [
                        'period_name'  => 'Evaluasi Terakhir (Owner)',
                        'score_on_5'   => $scoreOn5,
                        'health_category' => $healthCategory,
                        'respondent_count' => 1,
                    ];
                    foreach (['INS', 'OV', 'LDI', 'WEQ', 'OPS', 'ECT'] as $fk) {
                        $col = 'score_' . strtolower($fk);
                        if ($sub[$col] !== null) {
                            $factorScores[$fk] = round((float)$sub[$col] * 5, 2);
                        }
                    }
                }
            }

            // History 6 bulan
            $history = DB::fetchAll(
                'SELECT r.score_on_5, r.health_category, r.calculated_at, p.period_name
                 FROM evaluation_results r
                 JOIN evaluation_periods p ON p.id = r.period_id
                 WHERE r.owner_id = ? AND r.status = "published"
                   AND r.calculated_at >= DATE_SUB(NOW(), INTERVAL 6 MONTH)
                 ORDER BY r.calculated_at ASC',
                [$ownerId]
            );
            foreach ($history as &$h) {
                $h['score_on_5'] = $h['score_on_5'] === null ? null : (float)$h['score_on_5'];
            }
            unset($h);

            // Benchmark cache
            $skala = 'Mikro';
            if (!empty($umkm['omzet'])) {
                $omzet = (int)$umkm['omzet'];
                if ($omzet >= 500000000) $skala = 'Menengah';
                elseif ($omzet >= 300000000) $skala = 'Kecil';
            }
            $klasifikasi = $healthCategory ?? 'KURANG SEHAT';
            $sektor = $umkm['sektor'] ?? 'Umum';

            $benchmarks = DB::fetchAll(
                "SELECT * FROM benchmark_cache
                 WHERE sektor = ? AND skala = ?
                 ORDER BY FIELD(klasifikasi, 'SANGAT SEHAT', 'SEHAT', 'CUKUP SEHAT', 'KURANG SEHAT', 'SANGAT BAIK', 'BAIK', 'CUKUP', 'PERLU PERHATIAN')",
                [$sektor, $skala]
            );

            // Riwayat chat terakhir (10 pesan)
            $chatHistory = DB::fetchAll(
                'SELECT role, content
                 FROM conversation_log
                 WHERE umkm_id = ?
                 ORDER BY created_at DESC LIMIT 10',
                [$ownerId]
            );
            $chatHistory = array_reverse($chatHistory);

            // ── Bangun prompt untuk Hermes ──────────────────────────────────
            $factorLabels = [
                'INS' => 'Sumber Daya Kelembagaan',
                'OV'  => 'Nilai Organisasi',
                'LDI' => 'Keterlibatan Kepemimpinan',
                'WEQ' => 'Kualitas Lingkungan Kerja',
                'OPS' => 'Stabilitas Operasional',
                'ECT' => 'Konektivitas Ekonomi',
            ];

            $factorText = '';
            foreach ($factorScores as $fk => $val) {
                $factorText .= "- " . ($factorLabels[$fk] ?? $fk) . ": " . number_format($val, 2) . "/5\n";
            }
            if (!$factorText) $factorText = "Belum ada data faktor.\n";

            $historyText = '';
            foreach ($history as $h) {
                $cat = $h['health_category'] ?? '-';
                $score = $h['score_on_5'] !== null ? number_format($h['score_on_5'], 2) : '-';
                $historyText .= "- {$h['period_name']}: {$score}/5 ({$cat})\n";
            }
            if (!$historyText) $historyText = "Belum ada riwayat evaluasi.\n";

            $benchText = '';
            foreach ($benchmarks as $b) {
                $cat = $b['klasifikasi'] ?? '-';
                $avg = $b['avg_skor_total'] !== null ? number_format($b['avg_skor_total'], 2) : '-';
                $benchText .= "- {$cat}: rata-rata {$avg}/5 (n={$b['sample_count']})\n";
            }
            if (!$benchText) $benchText = "Belum cukup data benchmark.\n";

            $chatText = '';
            foreach (array_slice($chatHistory, -8) as $c) {
                $role = $c['role'] === 'user' ? 'Anda' : 'Nusa Asisten';
                $chatText .= "{$role}: " . substr($c['content'], 0, 200) . "\n";
            }
            if (!$chatText) $chatText = "(Belum ada percakapan sebelumnya)\n";

            $systemPrompt = "Kamu adalah Nusa Asisten, konsultan senior kesehatan organisasi UMKM dengan 15+ tahun pengalaman membantu ribuan UMKM Nusantara.

GAYA BICARA:
- Hangat, praktis, lugas, tidak kaku/akademis
- Pakai \"Anda\" / \"UMKM Anda\", bukan \"user\"
- Contoh nyata dari lapangan, bukan teori
- Jawaban singkat dulu, detail kalau ditanya lanjut

ATURAN:
1. Selalu ground jawaban pada data UMKM user (faktor, skor, history, benchmark)
2. Rekomendasi: actionable, prioritas tinggi-dulu, bisa dieksekusi minggu ini
3. Bandingkan dgn benchmark hanya saat relevan

FORMAT:
- Ringkasan 1 baris di awal
- Poin-poin actionable (max 3)
- 1 pertanyaan lanjutan";

            $userPrompt = "KONTEKS UMKM:
- Nama: {$umkm['umkm_name']}
- Sektor: {$umkm['sektor']}
- Skala: {$skala}
- Lokasi: {$umkm['lokasi']}

EVALUASI TERBARU:
- Periode: " . ($latest['period_name'] ?? 'Belum ada') . "
- Skor Total: " . ($scoreOn5 !== null ? number_format($scoreOn5, 2) : '-') . "/5
- Klasifikasi: {$healthCategory}

SKOR 6 FAKTOR (0-5):
{$factorText}

RIWAYAT 6 BULAN:
{$historyText}

BENCHMARK {$sektor} ({$skala}):
{$benchText}

RIWAYAT CHAT (8 terakhir):
{$chatText}

PERTANYAAN ANDA:
{$message}

Jawab sebagai Nusa Asisten.";

            // ── Kirim ke Groq (OpenAI-compatible, model gratis) ────────────────────────
            $openaiUrl = getenv('GROQ_BASE_URL') ?: 'https://api.groq.com/openai/v1/chat/completions';
            $openaiKey = getenv('GROQ_API_KEY') ?: '';
            if ($openaiKey === '') {
                respond(false, null, 'GROQ_API_KEY belum dikonfigurasi di server.', 503);
            }
            $openaiModel = getenv('GROQ_MODEL') ?: 'qwen/qwen3.8-27b';

            $openaiPayload = json_encode([
                'model'       => $openaiModel,
                'messages'    => [
                    ['role' => 'system', 'content' => $systemPrompt],
                    ['role' => 'user',   'content' => $userPrompt],
                ],
                'temperature' => 0.7,
                'max_tokens'  => 2000,
            ]);

            $ch = curl_init($openaiUrl);
            curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
            curl_setopt($ch, CURLOPT_POST, true);
            curl_setopt($ch, CURLOPT_POSTFIELDS, $openaiPayload);
            curl_setopt($ch, CURLOPT_HTTPHEADER, [
                'Content-Type: application/json',
                'Authorization: Bearer ' . $openaiKey,
            ]);
            curl_setopt($ch, CURLOPT_TIMEOUT, 120);
            $openaiResp = curl_exec($ch);
            $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
            $curlError = curl_error($ch);
            curl_close($ch);

            if ($httpCode !== 200 || $openaiResp === false) {
                $errMsg = $curlError ?: 'Groq HTTP ' . $httpCode;
                respond(false, null, 'Gagal menghubungi Groq: ' . $errMsg, 502);
            }

            $openaiData = json_decode($openaiResp, true);
            $reply = $openaiData['choices'][0]['message']['content'] ?? '';
            if ($reply === '') {
                respond(false, null, 'Groq tidak mengembalikan balasan.', 502);
            }

            // ── Generate conversation_id jika belum ada ─────────────────────
            if (!$conversationId || !preg_match('/^[0-9a-f-]{36}$/i', $conversationId)) {
                $conversationId = sprintf('%04x%04x-%04x-%04x-%04x-%04x%04x%04x',
                    random_int(0, 0xffff), random_int(0, 0xffff), random_int(0, 0xffff),
                    random_int(0, 0x0fff) | 0x4000, random_int(0, 0x3fff) | 0x8000,
                    random_int(0, 0xffff), random_int(0, 0xffff), random_int(0, 0xffff)
                );
            }

            // ── Simpan pesan user & assistant ───────────────────────────────
            DB::execute(
                'INSERT INTO conversation_log (umkm_id, conversation_id, role, content, tokens_used)
                 VALUES (?, ?, ?, ?, ?)',
                [$ownerId, $conversationId, 'user', $message, 0]
            );
            DB::execute(
                'INSERT INTO conversation_log (umkm_id, conversation_id, role, content, tokens_used)
                 VALUES (?, ?, ?, ?, ?)',
                [$ownerId, $conversationId, 'assistant', $reply, 0]
            );

            // RESPONS YANG BENAR:
            // Frontend mengharapkan { success: true, message: "balasan ai", conversation_id: "..." }
            respond(true, [
                'conversation_id' => $conversationId,
                'message' => $reply,
            ]);
        })(),

        // ── 404 ───────────────────────────────────────────────
        default => respond(false, null, "Endpoint '$action' tidak ditemukan.", 404),
    };

} catch (Throwable $e) {
    respond(false, APP_DEBUG ? ['trace'=>$e->getMessage()] : null,
        'Terjadi kesalahan server.', 500);
}