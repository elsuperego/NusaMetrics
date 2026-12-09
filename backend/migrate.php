<?php
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require_once __DIR__ . '/php/config.php';
require_once __DIR__ . '/php/db.php';

$options = getopt('', ['database:', 'apply']);
if (!isset($options['apply'], $options['database']) || $options['database'] !== DB_NAME) {
    fwrite(STDERR, "Usage: php backend/migrate.php --database=<configured database> --apply\n");
    exit(1);
}

try {
    $pdo = DB::pdo();
    if ($pdo->query('SELECT DATABASE()')->fetchColumn() !== $options['database']) {
        throw new RuntimeException('Database target mismatch.');
    }
    foreach (['users', 'submissions'] as $table) {
        $parent = DB::fetchOne(
            'SELECT t.ENGINE, c.COLUMN_TYPE FROM information_schema.TABLES t
             JOIN information_schema.COLUMNS c ON c.TABLE_SCHEMA=t.TABLE_SCHEMA AND c.TABLE_NAME=t.TABLE_NAME
             WHERE t.TABLE_SCHEMA=DATABASE() AND t.TABLE_NAME=? AND c.COLUMN_NAME="id"', [$table]
        );
        if (!$parent || $parent['ENGINE'] !== 'InnoDB' || !preg_match('/^int(?:\(\d+\))? unsigned$/', $parent['COLUMN_TYPE'])) {
            throw new RuntimeException('Incompatible parent table.');
        }
    }
    $pdo->exec(file_get_contents(__DIR__ . '/migrations/001_notifications.sql'));
    $columns = DB::fetchAll('SHOW COLUMNS FROM notifications');
    $expected = [
        'id' => ['int', 'NO'], 'user_id' => ['int', 'NO'], 'submission_id' => ['int', 'NO'],
        'type' => ['varchar(32)', 'NO'], 'title' => ['varchar(150)', 'NO'],
        'message' => ['text', 'NO'], 'created_at' => ['datetime(6)', 'NO'], 'read_at' => ['datetime(6)', 'YES'],
    ];
    if (count($columns) !== count($expected)) throw new RuntimeException('Unexpected notifications schema.');
    foreach ($columns as $column) {
        $spec = $expected[$column['Field']] ?? null;
        $type = preg_replace('/^int\(\d+\)/', 'int', $column['Type']);
        $wanted = $spec && $spec[0] === 'int' ? 'int unsigned' : ($spec[0] ?? '');
        if (!$spec || $type !== $wanted || $column['Null'] !== $spec[1] ||
            ($column['Field'] === 'id' && $column['Extra'] !== 'auto_increment')) {
            throw new RuntimeException('Incompatible notifications column.');
        }
    }
    $indexes = [];
    foreach (DB::fetchAll('SHOW INDEX FROM notifications') as $index) {
        $indexes[$index['Key_name']][(int)$index['Seq_in_index']] = $index['Column_name'];
    }
    foreach (['PRIMARY'=>['id'], 'idx_notifications_user_read_id'=>['user_id','read_at','id'],
              'idx_notifications_user_id'=>['user_id','id']] as $name => $fields) {
        if (array_values($indexes[$name] ?? []) !== $fields) throw new RuntimeException('Missing notifications index.');
    }
    $foreignKeys = DB::fetchAll(
        'SELECT k.COLUMN_NAME, k.REFERENCED_TABLE_NAME, k.REFERENCED_COLUMN_NAME
         FROM information_schema.KEY_COLUMN_USAGE k
         JOIN information_schema.REFERENTIAL_CONSTRAINTS r
           ON r.CONSTRAINT_SCHEMA=k.TABLE_SCHEMA AND r.TABLE_NAME=k.TABLE_NAME AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME
         WHERE k.TABLE_SCHEMA=DATABASE() AND k.TABLE_NAME="notifications"
           AND k.REFERENCED_TABLE_SCHEMA=DATABASE() AND r.DELETE_RULE="RESTRICT" AND r.UPDATE_RULE="CASCADE"'
    );
    $references = [];
    foreach ($foreignKeys as $key) $references[$key['COLUMN_NAME']] = $key['REFERENCED_TABLE_NAME'].'.'.$key['REFERENCED_COLUMN_NAME'];
    if (($references['user_id'] ?? '') !== 'users.id' || ($references['submission_id'] ?? '') !== 'submissions.id') {
        throw new RuntimeException('Missing notifications foreign key.');
    }
    $engine = DB::fetchOne('SELECT ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME="notifications"');
    if ($engine['ENGINE'] !== 'InnoDB') throw new RuntimeException('Notifications must use InnoDB.');
    echo "Notifications migration applied and verified; no notification data backfilled.\n";

    $statements = array_values(array_filter(array_map('trim', explode(';',
        file_get_contents(__DIR__ . '/migrations/002_employee_owner.sql')))));
    if (count($statements) !== 3) throw new RuntimeException('Invalid employee owner migration file.');
    $column = DB::fetchOne('SHOW COLUMNS FROM users LIKE "owner_id"');
    if (!$column) {
        $pdo->exec($statements[0]);
        $column = DB::fetchOne('SHOW COLUMNS FROM users LIKE "owner_id"');
    }
    if (!preg_match('/^int(?:\(\d+\))? unsigned$/', $column['Type']) ||
        $column['Null'] !== 'YES' || $column['Default'] !== null || $column['Extra'] !== '') {
        throw new RuntimeException('Incompatible users.owner_id column.');
    }
    $ownerIndex = DB::fetchAll('SHOW INDEX FROM users WHERE Key_name = "idx_users_owner_id"');
    if (!$ownerIndex) {
        $pdo->exec($statements[1]);
        $ownerIndex = DB::fetchAll('SHOW INDEX FROM users WHERE Key_name = "idx_users_owner_id"');
    }
    if (count($ownerIndex) !== 1 || $ownerIndex[0]['Column_name'] !== 'owner_id' ||
        (int)$ownerIndex[0]['Non_unique'] !== 1 || $ownerIndex[0]['Sub_part'] !== null ||
        $ownerIndex[0]['Index_type'] !== 'BTREE') {
        throw new RuntimeException('Incompatible employee owner index.');
    }
    $keySql = 'SELECT k.COLUMN_NAME, k.REFERENCED_TABLE_SCHEMA, k.REFERENCED_TABLE_NAME,
                      k.REFERENCED_COLUMN_NAME, r.DELETE_RULE, r.UPDATE_RULE
               FROM information_schema.KEY_COLUMN_USAGE k
               JOIN information_schema.REFERENTIAL_CONSTRAINTS r
                 ON r.CONSTRAINT_SCHEMA=k.TABLE_SCHEMA AND r.TABLE_NAME=k.TABLE_NAME AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME
               WHERE k.TABLE_SCHEMA=DATABASE() AND k.TABLE_NAME="users" AND k.CONSTRAINT_NAME="fk_users_owner"';
    $ownerKeys = DB::fetchAll($keySql);
    if (!$ownerKeys) {
        $pdo->exec($statements[2]);
        $ownerKeys = DB::fetchAll($keySql);
    }
    if (count($ownerKeys) !== 1 || $ownerKeys[0]['COLUMN_NAME'] !== 'owner_id' ||
        $ownerKeys[0]['REFERENCED_TABLE_SCHEMA'] !== DB_NAME ||
        $ownerKeys[0]['REFERENCED_TABLE_NAME'] !== 'users' || $ownerKeys[0]['REFERENCED_COLUMN_NAME'] !== 'id' ||
        $ownerKeys[0]['DELETE_RULE'] !== 'RESTRICT' || $ownerKeys[0]['UPDATE_RULE'] !== 'CASCADE') {
        throw new RuntimeException('Incompatible employee owner foreign key.');
    }

    // ── Migration 003: add id_umkm column ──────────────────────
    $idUmkmColumn = DB::fetchOne('SHOW COLUMNS FROM users LIKE "id_umkm"');
    if (!$idUmkmColumn) {
        $pdo->exec('ALTER TABLE users ADD COLUMN id_umkm VARCHAR(20) NULL DEFAULT NULL');
    }
    $idUmkmIndex = DB::fetchAll('SHOW INDEX FROM users WHERE Key_name = "idx_id_umkm"');
    if (!$idUmkmIndex) {
        $pdo->exec('ALTER TABLE users ADD INDEX idx_id_umkm (id_umkm)');
    }
    echo "ID UMKM migration applied and verified.\n";

    // ── Migration 004: invites table (NUSA-XXXXX kode undangan) ──
    $invitesTable = DB::fetchOne('SHOW TABLES LIKE "invites"');
    if (!$invitesTable) {
        $pdo->exec(file_get_contents(__DIR__ . '/migrations/004_invites.sql'));
    }
    $inviteCols = array_column(DB::fetchAll('SHOW COLUMNS FROM invites'), 'Field');
    foreach (['id','owner_id','invite_code','invited_email','status','expires_at','used_at','used_by','created_at'] as $c) {
        if (!in_array($c, $inviteCols, true)) throw new RuntimeException("Missing invites column: $c");
    }
    echo "Invites migration applied and verified.\n";

    // Count all owners, including inactive ones, so duplicate names never imply a link.
    $lastId = 0;
    $linked = 0;
    while ($batch = DB::fetchAll('SELECT id FROM users WHERE role="employee" AND owner_id IS NULL AND id > ? ORDER BY id LIMIT 500', [$lastId])) {
        $endId = (int)$batch[count($batch) - 1]['id'];
        $linked += DB::exec(
            'UPDATE users e JOIN (
                SELECT LOWER(TRIM(umkm_name)) AS name_key, MIN(id) AS owner_id
                FROM users WHERE role="owner" AND TRIM(umkm_name) <> ""
                GROUP BY LOWER(TRIM(umkm_name)) HAVING COUNT(*)=1
             ) o ON LOWER(TRIM(e.umkm_name))=o.name_key
             SET e.owner_id=o.owner_id, e.updated_at=e.updated_at
             WHERE e.role="employee" AND e.owner_id IS NULL AND e.id > ? AND e.id <= ?',
            [$lastId, $endId]
        );
        $lastId = $endId;
    }
    $unresolved = (int)$pdo->query('SELECT COUNT(*) FROM users WHERE role="employee" AND owner_id IS NULL')->fetchColumn();
    echo "Employee owner migration applied and verified; linked=$linked unresolved=$unresolved.\n";
} catch (Throwable $e) {
    $reason = $e instanceof PDOException ? 'Check target schema and database permissions.' : $e->getMessage();
    fwrite(STDERR, "Migration failed: $reason Additive DDL or owner links may already have applied; fix schema and rerun.\n");
    exit(1);
}
