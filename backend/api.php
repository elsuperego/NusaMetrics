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
        'SELECT id AS user_id, umkm_name, email, role, lokasi, sektor, omzet, is_active, owner_id
         FROM users WHERE id = ?', [$id]
    );
    if (!$user) respond(false, null, 'Pengguna tidak ditemukan.', 401);
    if (!$user['is_active']) respond(false, null, 'Akun tidak aktif.', 403);
    $user['user_id'] = (int)$user['user_id'];
    $user['is_active'] = (bool)$user['is_active'];
    $user['owner_id'] = $user['owner_id'] === null ? null : (int)$user['owner_id'];
    if ($user['role'] === 'employee') {
        if ($user['owner_id'] === null) {
            respond(false, null, 'Akun pegawai belum terhubung ke Owner. Hubungi dukungan untuk menghubungkan akun.', 409);
        }
        $owner = DB::fetchOne(
            'SELECT umkm_name, lokasi, sektor, omzet FROM users WHERE id = ? AND role = "owner" AND is_active = 1',
            [$user['owner_id']]
        );
        if (!$owner) respond(false, null, 'Owner terkait tidak tersedia atau tidak aktif. Hubungi dukungan.', 403);
        foreach (['umkm_name', 'lokasi', 'sektor', 'omzet'] as $field) $user[$field] = $owner[$field];
    }
    return $user;
}

function currentUser(): array {
    $auth = requireAuth();
    return userProfile((int)($auth['user_id'] ?? 0));
}

function factorAverages(): ?array {
    $data = DB::fetchOne('SELECT * FROM v_factor_averages');
    if ($data) {
        foreach (['ins', 'ov', 'ldi', 'weq', 'ops', 'ect'] as $factor) {
            $value = $data['avg_'.$factor];
            $data['avg_'.$factor.'_5'] = $value === null ? null : round((float)$value * 5, 2);
        }
    }
    return $data;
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
            if ($role === 'employee') {
                $ownerId = integerParam($body['owner_id'] ?? null, 1, 4294967295);
                $owner = DB::fetchOne(
                    'SELECT umkm_name, lokasi, sektor, omzet FROM users WHERE id = ? AND role = "owner" AND is_active = 1',
                    [$ownerId]
                );
                if (!$owner) respond(false, null, 'Owner tidak ditemukan atau tidak aktif.', 422);
                // Browser business fields are never authoritative for employees.
                $body = array_merge($body, $owner);
            }

            // Simpan user
            $hash = password_hash($password, PASSWORD_BCRYPT);
            $id   = DB::execute(
                'INSERT INTO users (umkm_name,email,password_hash,role,lokasi,sektor,omzet,owner_id)
                 VALUES (?,?,?,?,?,?,?,?)',
                [
                    $role === 'employee' ? $body['umkm_name'] : trim($body['umkm_name']),
                    $email,
                    $hash,
                    $role,
                    $role === 'employee' ? $body['lokasi'] : (trim($body['lokasi'] ?? '') ?: null),
                    $role === 'employee' ? $body['sektor'] : (trim($body['sektor'] ?? '') ?: null),
                    $role === 'employee' ? $body['omzet'] : (is_numeric($body['omzet'] ?? '') ? (int)$body['omzet'] : null),
                    $ownerId,
                ]
            );

            $profile = userProfile($id);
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

             // Cek peran cocok jika dikirim
             $roleInput = $body['role'] ?? '';
             if ($roleInput && $roleInput !== $user['role']) {
                 respond(false, null, "Akun ini terdaftar sebagai {$user['role']}, bukan $roleInput.", 403);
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

            // Cek apakah user ini sudah pernah mengisi kuesioner
            $alreadySubmitted = DB::fetchOne(
                'SELECT id FROM submissions WHERE user_id = ?',
                [$auth['user_id']]
            );
            if ($alreadySubmitted) {
                respond(false, null, 'Anda hanya dapat mengisi kuesioner sekali.', 403);
            }

            // Resolve identity from the DB so previously issued tokens survive owner edits.
            $submitData = array_merge($body, [
                'email'     => $auth['email']     ?? '',
                'umkm_name' => $auth['umkm_name'],
                'role'      => $role,
            ]);

            $result = Validator::validateSubmission($submitData, $role);

            // Jika peran adalah pegawai, validasi bahwa owner dari UMKM yang sama telah mengisi kuesioner
            $ownerSubmission = null;
            if ($role === 'employee') {
                if (!$result['valid']) {
                    respond(false, [
                        'errors'   => $result['errors'],
                        'warnings' => $result['warnings'],
                    ], 'Formulir ditolak: '.count($result['errors']).' error ditemukan.', 422);
                }

                $ownerSubmission = DB::fetchOne(
                    'SELECT s.id, s.score_ins, s.score_ops, s.score_ect, s.score_ov, s.score_ldi, s.score_weq, s.user_id
                     FROM submissions s
                     WHERE s.role = "owner" AND s.validation_pass = 1 AND s.user_id = ?
                     ORDER BY s.submitted_at DESC, s.id DESC LIMIT 1',
                    [$auth['owner_id']]
                );

                if (!$ownerSubmission) {
                    respond(false, null, 'Owner dari UMKM "' . $auth['umkm_name'] . '" belum mengisi kuesioner. Pegawai hanya dapat mengisi kuesioner setelah Owner mengisinya.', 403);
                }
            }

            // Simpan log validasi & submission apapun hasilnya
            $pdo = DB::pdo();
            $pdo->beginTransaction();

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

                $combinedFactorResults = null;

                if ($role === 'owner') {
                    $composite = $result['composite'];

                    // 1. Insert submissions header
                    DB::execute(
                        'INSERT INTO submissions
                           (user_id,role,status,validation_pass,
                            score_ins,score_ov,score_ldi,score_weq,score_ops,score_ect,
                            score_composite,score_on_5,health_category)
                         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
                        [
                            $auth['user_id'],
                            $role,
                            $result['valid'] ? 'submitted' : 'rejected',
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

                    // 2. Insert jawaban individual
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

                    // 3. Insert validation log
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
                    // Peran Pegawai: Akumulasikan/Gabungkan ke kuesioner Owner

                    // 1. Record employee submission to track that they have submitted
                    DB::execute(
                        'INSERT INTO submissions
                           (user_id,role,status,validation_pass,
                            score_ins,score_ov,score_ldi,score_weq,score_ops,score_ect,
                            score_composite,score_on_5,health_category)
                         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
                        [
                            $auth['user_id'],
                            $role,
                            'submitted',
                            0, // validation_pass = 0 so it won't affect dashboard stats/lists/charts directly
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

                    // 2. Hitung rata-rata skor semua pegawai di UMKM yang sama (termasuk yang baru saja di-insert)
                    $empAvg = DB::fetchOne(
                        'SELECT 
                           AVG(s.score_ov) AS avg_ov,
                           AVG(s.score_ldi) AS avg_ldi,
                           AVG(s.score_weq) AS avg_weq
                         FROM submissions s
                         JOIN users u ON s.user_id = u.id
                         WHERE u.owner_id = ? AND s.role = "employee"',
                        [$auth['owner_id']]
                    );

                    $ownerSubmissionId = (int)$ownerSubmission['id'];

                    // Hitung gabungan factorResults dengan rata-rata akumulasi pegawai
                    $combinedFactorResults = [
                        'INS' => ['normScore' => $ownerSubmission['score_ins']],
                        'OPS' => ['normScore' => $ownerSubmission['score_ops']],
                        'ECT' => ['normScore' => $ownerSubmission['score_ect']],
                        'OV'  => ['normScore' => $empAvg['avg_ov']  !== null ? round((float)$empAvg['avg_ov'], 4)  : null],
                        'LDI' => ['normScore' => $empAvg['avg_ldi'] !== null ? round((float)$empAvg['avg_ldi'], 4) : null],
                        'WEQ' => ['normScore' => $empAvg['avg_weq'] !== null ? round((float)$empAvg['avg_weq'], 4) : null],
                    ];

                    $composite = Validator::computeComposite($combinedFactorResults);

                    // 3. Update submissions header milik Owner dengan hasil akumulasi gabungan
                    DB::execute(
                        'UPDATE submissions
                         SET score_ov = ?,
                             score_ldi = ?,
                             score_weq = ?,
                             score_composite = ?,
                             score_on_5 = ?,
                             health_category = ?,
                             status = "validated",
                             validation_pass = 1
                         WHERE id = ?',
                        [
                            $combinedFactorResults['OV']['normScore'],
                            $combinedFactorResults['LDI']['normScore'],
                            $combinedFactorResults['WEQ']['normScore'],
                            $composite['composite'] ?? null,
                            $composite['scoreOn5']  ?? null,
                            $composite['category']  ?? null,
                            $ownerSubmissionId
                        ]
                    );

                    // 4. Insert/Update jawaban individual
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

                    // 3. Insert validation log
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

                    // Gabungkan scores untuk response agar frontend menampilkan hasil lengkap yang disatukan
                    $combinedScores = [
                        'INS' => [
                            'normScore' => $ownerSubmission['score_ins'],
                            'scoreOn5'  => $ownerSubmission['score_ins'] !== null ? round($ownerSubmission['score_ins'] * 5, 2) : null,
                        ],
                        'OPS' => [
                            'normScore' => $ownerSubmission['score_ops'],
                            'scoreOn5'  => $ownerSubmission['score_ops'] !== null ? round($ownerSubmission['score_ops'] * 5, 2) : null,
                        ],
                        'ECT' => [
                            'normScore' => $ownerSubmission['score_ect'],
                            'scoreOn5'  => $ownerSubmission['score_ect'] !== null ? round($ownerSubmission['score_ect'] * 5, 2) : null,
                        ],
                        'OV'  => [
                            'normScore' => $combinedFactorResults['OV']['normScore'],
                            'scoreOn5'  => $combinedFactorResults['OV']['normScore'] !== null ? round($combinedFactorResults['OV']['normScore'] * 5, 2) : null,
                        ],
                        'LDI' => [
                            'normScore' => $combinedFactorResults['LDI']['normScore'],
                            'scoreOn5'  => $combinedFactorResults['LDI']['normScore'] !== null ? round($combinedFactorResults['LDI']['normScore'] * 5, 2) : null,
                        ],
                        'WEQ' => [
                            'normScore' => $combinedFactorResults['WEQ']['normScore'],
                            'scoreOn5'  => $combinedFactorResults['WEQ']['normScore'] !== null ? round($combinedFactorResults['WEQ']['normScore'] * 5, 2) : null,
                        ],
                    ];
                    $result['scores'] = $combinedScores;
                }

                if ($result['valid']) {
                    DB::exec(
                        'INSERT INTO notifications (user_id, submission_id, type, title, message, created_at)
                         VALUES (?, ?, ?, ?, ?, UTC_TIMESTAMP(6))',
                        [$auth['user_id'], $submissionId, 'submission_submitted',
                         'Formulir tersimpan', 'Formulir Anda berhasil disimpan.']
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

            respond(true, [
                'submission_id' => $submissionId,
                'scores'        => $result['scores'],
                'composite'     => $composite ?? $result['composite'],
                'warnings'      => $result['warnings'],
            ], 'Formulir berhasil disimpan.');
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
                'SELECT s.submission_id, s.umkm_name, s.lokasi, s.sektor, s.role,
                        s.score_ins, s.score_ov, s.score_ldi, s.score_weq, s.score_ops, s.score_ect,
                        s.score_composite, s.score_on_5, s.health_category, s.submitted_at, u.omzet
                 FROM v_submission_summary s
                 LEFT JOIN users u ON s.user_id = u.id
                 WHERE s.validation_pass = 1
                   AND (s.umkm_name LIKE ? OR s.lokasi LIKE ? OR s.sektor LIKE ?)
                 ORDER BY s.submitted_at ASC, s.submission_id ASC
                 LIMIT ? OFFSET ?',
                [$search, $search, $search, $limit, $offset]
            );
            $total = DB::fetchOne(
                'SELECT COUNT(*) as cnt FROM v_submission_summary
                 WHERE validation_pass = 1
                   AND (umkm_name LIKE ? OR lokasi LIKE ? OR sektor LIKE ?)',
                [$search, $search, $search]
            );
            respond(true, ['rows'=>$rows, 'total'=>(int)($total['cnt']??0), 'limit'=>$limit, 'offset'=>$offset]);
        })(),

        // ── GET /api.php?action=umkm_owners ─────────────────────
                $action === 'umkm_owners' && $method === 'GET' => (function () {
                    // Public endpoint - tidak butuh auth
                    $rows = DB::fetchAll(
                        'SELECT id, umkm_name, lokasi FROM users WHERE role = "owner" AND is_active = 1 ORDER BY umkm_name ASC, id ASC'
                    );
                    foreach ($rows as &$row) $row['id'] = (int)$row['id'];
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

                // ── GET /api.php?action=factor_averages ───────────────
        $action === 'factor_averages' && $method === 'GET' => (function () {
            requireAuth();
            respond(true, factorAverages());
        })(),

        // ── 404 ───────────────────────────────────────────────
        default => respond(false, null, "Endpoint '$action' tidak ditemukan.", 404),
    };

} catch (Throwable $e) {
    respond(false, APP_DEBUG ? ['trace'=>$e->getMessage()] : null,
        'Terjadi kesalahan server.', 500);
}