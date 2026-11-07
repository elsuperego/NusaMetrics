<?php
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require_once dirname(__DIR__) . '/php/config.php';
require_once dirname(__DIR__) . '/php/validator.php';

function check(bool $condition, string $description): void {
    global $checks;
    if (!$condition) throw new RuntimeException($description);
    $checks++;
    echo "PASS: $description\n";
}

function command(array $args, array $environment): int {
    $process = proc_open($args, [0=>['pipe','r'], 1=>['pipe','w'], 2=>['pipe','w']], $pipes, dirname(__DIR__), $environment);
    if (!is_resource($process)) throw new RuntimeException('Cannot launch PHP process.');
    fclose($pipes[0]);
    stream_get_contents($pipes[1]);
    stream_get_contents($pipes[2]);
    fclose($pipes[1]);
    fclose($pipes[2]);
    return proc_close($process);
}

function api(string $action, string $method = 'GET', ?string $token = null, ?array $body = null, array $query = []): array {
    global $baseUrl;
    $headers = "Content-Type: application/json\r\n";
    if ($token !== null) $headers .= "Authorization: Bearer $token\r\n";
    $context = stream_context_create(['http'=>[
        'method'=>$method, 'header'=>$headers, 'content'=>$body === null ? '' : json_encode($body),
        'ignore_errors'=>true, 'timeout'=>10,
    ]]);
    $response = file_get_contents($baseUrl.'/api.php?'.http_build_query(['action'=>$action] + $query), false, $context);
    preg_match('/\s(\d{3})\s/', $http_response_header[0] ?? '', $status);
    $decoded = json_decode($response, true);
    if (!is_array($decoded)) throw new RuntimeException('API did not return JSON.');
    return [(int)($status[1] ?? 0), $decoded];
}

function fixtureUser(PDO $pdo, string $name, string $role, string $email, ?int $ownerId = null): int {
    $stmt = $pdo->prepare('INSERT INTO users (umkm_name,email,password_hash,role,lokasi,sektor) VALUES (?,?,?,?,?,?)');
    $stmt->execute([$name,$email,password_hash('Test-only-password', PASSWORD_BCRYPT),$role,'Test city','Test sector']);
    $id = (int)$pdo->lastInsertId();
    if ($ownerId !== null) $pdo->prepare('UPDATE users SET owner_id=? WHERE id=?')->execute([$ownerId, $id]);
    return $id;
}

function login(string $email): string {
    [$status,$response] = api('login', 'POST', null, ['email'=>$email,'password'=>'Test-only-password']);
    if ($status !== 200) throw new RuntimeException('Fixture login failed.');
    return $response['data']['token'];
}

function answers(string $role, int $value): array {
    $body = [];
    foreach (Validator::$FACTOR_SCHEMA as $factor) {
        if ($factor['role'] !== $role) continue;
        foreach ($factor['questions'] as $question) $body[$question['id']] = min($value, $factor['scale_max']);
    }
    return $body;
}

$checks = 0;
$server = null;
$pdo = null;
$admin = null;
$log = null;
$testDatabase = 'nexaumkm_test_'.bin2hex(random_bytes(6));
$created = false;
$exitCode = 0;
try {
    if ($testDatabase === DB_NAME || !preg_match('/^nexaumkm_test_[a-f0-9]{12}$/D', $testDatabase)) {
        throw new RuntimeException('Unsafe test database target.');
    }
    $admin = new PDO('mysql:host='.DB_HOST.';port='.DB_PORT.';charset='.DB_CHARSET, DB_USER, DB_PASS,
        [PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
    $admin->exec('CREATE DATABASE `'.$testDatabase.'` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
    $created = true;
    $pdo = new PDO('mysql:host='.DB_HOST.';port='.DB_PORT.';dbname='.$testDatabase.';charset='.DB_CHARSET, DB_USER, DB_PASS,
        [PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
    check($pdo->query('SELECT DATABASE()')->fetchColumn() === $testDatabase, 'All fixtures target a newly created isolated TEST database');
    $schema = file_get_contents(dirname(__DIR__).'/database.sql');
    preg_match_all('/CREATE TABLE IF NOT EXISTS `(users|submissions|answers|validation_log)` \(.*?;/s', $schema, $tables);
    if (count($tables[0]) !== 4) throw new RuntimeException('Test table definitions not found.');
    foreach ($tables[0] as $sql) $pdo->exec($sql);
    preg_match_all('/CREATE OR REPLACE VIEW `v_(submission_summary|factor_averages)` AS.*?;/s', $schema, $views);
    if (count($views[0]) !== 2) throw new RuntimeException('Test view definitions not found.');
    foreach ($views[0] as $sql) $pdo->exec($sql);
    $environment = array_merge(getenv(), [
        'DB_HOST'=>DB_HOST, 'DB_PORT'=>(string)DB_PORT, 'DB_NAME'=>$testDatabase,
        'DB_USER'=>DB_USER, 'DB_PASS'=>DB_PASS, 'APP_ENV'=>'production',
        'JWT_SECRET'=>bin2hex(random_bytes(32)),
    ]);
    $migration = [PHP_BINARY, dirname(__DIR__).'/migrate.php', '--database='.$testDatabase, '--apply'];
    check(command([PHP_BINARY, dirname(__DIR__).'/migrate.php'], $environment) !== 0, 'Migration refuses missing explicit target/apply');
    check(command([PHP_BINARY, dirname(__DIR__).'/migrate.php', '--database=wrong_target', '--apply'], $environment) !== 0,
        'Migration refuses a mismatched database target');
    $legacyOwner = fixtureUser($pdo, 'Legacy unique', 'owner', 'legacy-owner@example.test');
    $legacyEmployee = fixtureUser($pdo, '  LEGACY UNIQUE  ', 'employee', 'legacy-employee@example.test');
    fixtureUser($pdo, 'Legacy duplicate', 'owner', 'duplicate-a@example.test');
    $duplicateOwner = fixtureUser($pdo, ' legacy DUPLICATE ', 'owner', 'duplicate-b@example.test');
    $pdo->exec('UPDATE users SET is_active=0 WHERE id='.$duplicateOwner);
    $ambiguousEmployee = fixtureUser($pdo, 'Legacy duplicate', 'employee', 'ambiguous@example.test');
    $unmatchedEmployee = fixtureUser($pdo, 'Unknown legacy business', 'employee', 'unmatched@example.test');
    fixtureUser($pdo, '', 'owner', 'blank-owner@example.test');
    $blankEmployee = fixtureUser($pdo, '', 'employee', 'blank-employee@example.test');
    $legacyUsers = $pdo->query('SELECT * FROM users ORDER BY id')->fetchAll();
    check(command($migration, $environment) === 0, 'Additive migrations create and verify notifications and owner relationship');
    check((int)$pdo->query('SELECT owner_id FROM users WHERE id='.$legacyEmployee)->fetchColumn() === $legacyOwner,
        'Legacy backfill links only the unique normalized owner name');
    check((int)$pdo->query('SELECT COUNT(*) FROM users WHERE id IN ('.$ambiguousEmployee.','.$unmatchedEmployee.','.$blankEmployee.') AND owner_id IS NULL')->fetchColumn() === 3,
        'Backfill leaves duplicate (including inactive), unknown, and empty names unresolved');
    $afterBackfill = $pdo->query('SELECT * FROM users ORDER BY id')->fetchAll();
    foreach ($afterBackfill as &$row) unset($row['owner_id']);
    unset($row);
    check($legacyUsers === $afterBackfill, 'Backfill preserves every preexisting user field, including password and timestamps');
    check((int)$pdo->query('SELECT COUNT(*) FROM notifications')->fetchColumn() === 0, 'Migration creates no notification events');
    $owner = fixtureUser($pdo, 'Test business', 'owner', 'owner@example.test');
    $employee = fixtureUser($pdo, 'Test business', 'employee', 'employee@example.test', $owner);
    $employee2 = fixtureUser($pdo, 'Test business', 'employee', 'employee2@example.test', $owner);
    $invalidEmployee = fixtureUser($pdo, 'Test business', 'employee', 'invalid-employee@example.test', $owner);
    $invalidOwner = fixtureUser($pdo, 'Rejected business', 'owner', 'invalid-owner@example.test');
    $rollbackOwner = fixtureUser($pdo, 'Rollback business', 'owner', 'rollback@example.test');
    $orphanOwner = fixtureUser($pdo, 'No owner submission', 'owner', 'orphan-owner@example.test');
    $orphan = fixtureUser($pdo, 'No owner submission', 'employee', 'orphan@example.test', $orphanOwner);
    $socket = stream_socket_server('tcp://127.0.0.1:0', $errno, $error);
    if (!$socket) throw new RuntimeException('Cannot allocate local test port.');
    $address = stream_socket_get_name($socket, false);
    fclose($socket);
    $baseUrl = 'http://'.$address;
    $log = tmpfile();
    $server = proc_open([PHP_BINARY, '-S', $address, '-t', dirname(__DIR__)],
        [0=>['pipe','r'],1=>$log,2=>$log], $pipes, dirname(__DIR__), $environment);
    if (!is_resource($server)) throw new RuntimeException('Cannot launch isolated test API.');
    fclose($pipes[0]);
    $ready = false;
    for ($i=0; $i<50; $i++) {
        $connection = @stream_socket_client('tcp://'.$address, $errno, $error, 0.1);
        if ($connection) { fclose($connection); $ready = true; break; }
        usleep(100000);
    }
    if (!$ready) throw new RuntimeException('Isolated test API did not start.');
    foreach (['me','notifications'] as $action) {
        check(api($action)[0] === 401, "$action requires authentication");
    }
    check(api('notifications_read', 'POST', null, ['all'=>true])[0] === 401, 'Mark-read requires authentication');
    $ownerToken = login('owner@example.test');
    $employeeToken = login('employee@example.test');
    $employee2Token = login('employee2@example.test');
    $invalidEmployeeToken = login('invalid-employee@example.test');
    $invalidOwnerToken = login('invalid-owner@example.test');
    $rollbackToken = login('rollback@example.test');
    $orphanToken = login('orphan@example.test');
    $pdo->prepare('UPDATE users SET lokasi=? WHERE id=?')->execute(['Updated city',$owner]);
    $profile = api('me', 'GET', $ownerToken)[1]['data'];
    check($profile['user_id'] === $owner && $profile['lokasi'] === 'Updated city' &&
        array_keys($profile) === ['user_id','umkm_name','email','role','lokasi','sektor','omzet','is_active','owner_id'],
        'me returns the current own profile with an explicit secret-free field allowlist');
    $dashboard = api('dashboard', 'GET', $ownerToken)[1]['data'];
    check($dashboard['factor_averages']['avg_ins_5'] === null && $dashboard['stats']['avg_score_pct'] === null &&
        $dashboard['factor_stddev']['stddev_ins'] === null && $dashboard['category_counts'] === [],
        'Empty dashboard retains null averages/deviations and has no invented categories');
    check(api('factor_averages', 'GET', $ownerToken)[1]['data']['avg_ov_5'] === null, 'Factor averages preserve missing values as null');
    check(api('notifications', 'GET', $ownerToken)[1]['data'] === ['rows'=>[], 'unread_count'=>0, 'limit'=>20, 'next_before_id'=>null],
        'New users have an empty notification feed, including after login/read operations');
    check(api('submit','POST',$orphanToken,answers('employee',3))[0] === 403, 'Employee cannot submit before its owner');
    [$status,$response] = api('submit','POST',$ownerToken,answers('owner',2));
    $ownerSubmission = $response['data']['submission_id'] ?? 0;
    check($status === 200 && $ownerSubmission > 0, 'Owner form succeeds');
    $ownerBefore = $pdo->query('SELECT * FROM submissions WHERE id='.$ownerSubmission)->fetch();
    check(api('dashboard','GET',$ownerToken)[1]['data']['factor_averages']['avg_ov_5'] === null,
        'Unanswered employee factors remain null, not zero');
    $ownerFeed = api('notifications','GET',$ownerToken)[1]['data'];
    $ownerNotification = $ownerFeed['rows'][0]['id'];
    check(count($ownerFeed['rows']) === 1 && $ownerFeed['unread_count'] === 1 &&
        $ownerFeed['rows'][0]['submission_id'] === $ownerSubmission &&
        $ownerFeed['rows'][0]['type'] === 'submission_submitted' &&
        preg_match('/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/D', $ownerFeed['rows'][0]['created_at']) === 1 &&
        $ownerFeed['rows'][0]['read_at'] === null, 'Successful owner submission emits one own event with UTC timestamp');
    check(api('submit','POST',$ownerToken,answers('owner',2))[0] === 403 &&
        (int)$pdo->query('SELECT COUNT(*) FROM notifications')->fetchColumn() === 1, 'Duplicate submission creates no event');
    $pdo->prepare('INSERT INTO answers (submission_id,factor_key,question_id,question_code,answer_value,scale_max) VALUES (?,"OV","ov_oh18","OH-18",2,5)')->execute([$ownerSubmission]);
    $pdo->prepare('INSERT INTO validation_log (submission_id,level,error_code,message) VALUES (?,"info","LEGACY_TEST","Legacy fixture")')->execute([$ownerSubmission]);
    $legacyAnswers = $pdo->query('SELECT * FROM answers WHERE submission_id='.$ownerSubmission.' ORDER BY id')->fetchAll();
    $legacyLogs = $pdo->query('SELECT * FROM validation_log WHERE submission_id='.$ownerSubmission.' ORDER BY id')->fetchAll();
    foreach ([[$employeeToken,$employee,3],[$employee2Token,$employee2,5]] as [$token,$userId,$value]) {
        [$status,$response] = api('submit','POST',$token,answers('employee',$value));
        $submission = $response['data']['submission_id'] ?? 0;
        $stored = $pdo->query('SELECT * FROM submissions WHERE id='.(int)$submission)->fetch();
        check($status === 200 && $submission !== $ownerSubmission && (int)$stored['user_id'] === $userId && (int)$stored['validation_pass'] === 0,
            'Employee response retains its own submission ID and stays outside validated population');
        check((int)$pdo->query('SELECT COUNT(*) FROM answers WHERE submission_id='.(int)$submission)->fetchColumn() === 19 &&
            (int)$pdo->query('SELECT COUNT(*) FROM validation_log WHERE submission_id='.(int)$submission)->fetchColumn() > 0,
            'Employee answers and validation warnings belong to employee submission');
        $feed = api('notifications','GET',$token)[1]['data'];
        check(count($feed['rows']) === 1 && $feed['rows'][0]['submission_id'] === $submission,
            'Employee event references its own actual form, not owner aggregate');
    }
    check($pdo->query('SELECT * FROM answers WHERE submission_id='.$ownerSubmission.' ORDER BY id')->fetchAll() === $legacyAnswers &&
        $pdo->query('SELECT * FROM validation_log WHERE submission_id='.$ownerSubmission.' ORDER BY id')->fetchAll() === $legacyLogs,
        'Previously stored owner answers/logs are untouched, including legacy employee answers');
    $aggregated = $pdo->query('SELECT * FROM submissions WHERE id='.$ownerSubmission)->fetch();
    $expectedFactors = ['INS'=>['normScore'=>$ownerBefore['score_ins']], 'OPS'=>['normScore'=>$ownerBefore['score_ops']],
        'ECT'=>['normScore'=>$ownerBefore['score_ect']], 'OV'=>['normScore'=>0.8], 'LDI'=>['normScore'=>0.8], 'WEQ'=>['normScore'=>0.8]];
    $expectedComposite = Validator::computeComposite($expectedFactors);
    check((float)$aggregated['score_ov'] === 0.8 && (float)$aggregated['score_ldi'] === 0.8 && (float)$aggregated['score_weq'] === 0.8 &&
        (float)$aggregated['score_composite'] === $expectedComposite['composite'] &&
        $aggregated['score_ins'] === $ownerBefore['score_ins'] && $aggregated['health_category'] === $expectedComposite['category'],
        'Owner aggregation retains existing employee averages and weighted composite formula');
    check(api('submit','POST',$invalidEmployeeToken,[])[0] === 422, 'Invalid employee form is rejected');
    check(api('submit','POST',$invalidOwnerToken,[])[0] === 422, 'Invalid owner form keeps existing rejected-submission behavior');
    check((int)$pdo->query('SELECT COUNT(*) FROM notifications')->fetchColumn() === 3, 'Rejected forms and aggregate updates emit no notification');
    $list = api('umkm_list','GET',$ownerToken,null,['search'=>'Test business'])[1]['data'];
    check($list['total'] === 1 && (int)$list['rows'][0]['submission_id'] === $ownerSubmission &&
        $list['rows'][0]['score_ins'] === $aggregated['score_ins'] && $list['rows'][0]['score_ov'] === $aggregated['score_ov'] &&
        isset($list['rows'][0]['score_ldi'],$list['rows'][0]['score_weq'],$list['rows'][0]['score_ops'],$list['rows'][0]['score_ect']),
        'UMKM list returns stored factor scores and real ID with unchanged validated/search filter');
    $dashboard = api('dashboard','GET',$ownerToken)[1]['data'];
    check((int)$dashboard['stats']['total_umkm'] === 1 &&
        $dashboard['category_counts'] === [['health_category'=>$aggregated['health_category'],'count'=>1]] &&
        (float)$dashboard['factor_stddev']['stddev_ov'] === 0.0,
        'Dashboard category counts and population stddev use the existing validated population');
    foreach ([['limit'=>0],['limit'=>101],['limit'=>-1],['limit'=>[1]],['before_id'=>'abc'],['before_id'=>0]] as $query) {
        check(api('notifications','GET',$ownerToken,null,$query)[0] === 400, 'Notification pagination rejects invalid input');
    }
    check(api('umkm_list','GET',$ownerToken,null,['offset'=>-1])[0] === 400, 'UMKM pagination rejects negative offset');
    check(api('notifications','GET',$employeeToken,null,['user_id'=>$owner])[1]['data']['rows'][0]['user_id'] === $employee,
        'Notification reads ignore attempts to select another user');
    check(api('notifications_read','POST',$employeeToken,['id'=>$ownerNotification])[1]['data']['updated'] === 0 &&
        api('notifications','GET',$ownerToken)[1]['data']['unread_count'] === 1, 'Cross-user mark-read cannot modify another feed');
    check(api('notifications_read','POST',$ownerToken,['id'=>$ownerNotification])[1]['data']['updated'] === 1,
        'Owner can mark own event read');
    $readAt = api('notifications','GET',$ownerToken)[1]['data']['rows'][0]['read_at'];
    check(str_ends_with($readAt,'Z') && api('notifications_read','POST',$ownerToken,['id'=>$ownerNotification])[1]['data']['updated'] === 0 &&
        api('notifications','GET',$ownerToken)[1]['data']['rows'][0]['read_at'] === $readAt, 'Mark-read is idempotent and retains the first UTC read timestamp');
    check(api('notifications_read','POST',$employeeToken,['all'=>true])[1]['data']['updated'] === 1 &&
        api('notifications','GET',$employee2Token)[1]['data']['unread_count'] === 1, 'Mark-all affects only authenticated user');
    foreach ([[],['all'=>false],['all'=>'true'],['id'=>0],['all'=>true,'id'=>1]] as $body) {
        check(api('notifications_read','POST',$ownerToken,$body)[0] === 400, 'Mark-read rejects ambiguous/invalid bodies');
    }
    $pdo->exec('CREATE TRIGGER test_notification_failure BEFORE INSERT ON notifications FOR EACH ROW SIGNAL SQLSTATE "45000" SET MESSAGE_TEXT="Forced test failure"');
    check(api('submit','POST',$rollbackToken,answers('owner',2))[0] === 500 &&
        (int)$pdo->query('SELECT COUNT(*) FROM submissions WHERE user_id='.$rollbackOwner)->fetchColumn() === 0,
        'Notification insert failure rolls back owner submission, answers and logs');
    $beforeFailure = $pdo->query('SELECT * FROM submissions WHERE id='.$ownerSubmission)->fetch();
    check(api('submit','POST',$invalidEmployeeToken,answers('employee',1))[0] === 500 &&
        (int)$pdo->query('SELECT COUNT(*) FROM submissions WHERE user_id='.$invalidEmployee)->fetchColumn() === 0 &&
        $pdo->query('SELECT * FROM submissions WHERE id='.$ownerSubmission)->fetch() === $beforeFailure,
        'Notification insert failure rolls back employee form and owner aggregate update');
    $pdo->exec('DROP TRIGGER test_notification_failure');
    check(api('submit','POST',$rollbackToken,answers('owner',1))[0] === 200, 'Rolled-back form can be submitted successfully after storage recovers');
    $dashboard = api('dashboard','GET',$ownerToken)[1]['data'];
    $expectedCategories = $pdo->query('SELECT health_category, COUNT(*) AS count FROM submissions WHERE validation_pass=1 GROUP BY health_category ORDER BY health_category')->fetchAll();
    $expectedDeviation = (float)$pdo->query('SELECT STDDEV_POP(score_ins) FROM submissions WHERE validation_pass=1')->fetchColumn();
    check($dashboard['category_counts'] === $expectedCategories && count($expectedCategories) === 2 &&
        abs($dashboard['factor_stddev']['stddev_ins'] - $expectedDeviation) < 0.0000001 && $expectedDeviation > 0 &&
        (float)$dashboard['factor_stddev']['stddev_ov'] === 0.0,
        'Multiple real categories and nonzero population deviations match SQL; missing scores are excluded');
    check(api('umkm_list','GET',$ownerToken,null,['search'=>'absent business'])[1]['data']['total'] === 0,
        'UMKM search count and rows honor existing filter');
    $beforeMigration = $pdo->query('SELECT * FROM notifications ORDER BY id')->fetchAll();
    check(command($migration, $environment) === 0 && $pdo->query('SELECT * FROM notifications ORDER BY id')->fetchAll() === $beforeMigration,
        'Migration rerun preserves notifications and creates no historical events');
    $snapshot = $pdo->query('SELECT * FROM submissions ORDER BY id')->fetchAll();
    check(command($migration, $environment) === 0 && $pdo->query('SELECT * FROM submissions ORDER BY id')->fetchAll() === $snapshot,
        'Migration never rewrites existing submissions or scores');
    $pdo->exec('ALTER TABLE notifications DROP INDEX idx_notifications_user_read_id');
    check(command($migration, $environment) !== 0, 'Migration refuses an incompatible existing notifications schema');
    $pdo->exec('ALTER TABLE notifications ADD INDEX idx_notifications_user_read_id (user_id,read_at,id)');
    $pdo->exec('INSERT INTO notifications (user_id,submission_id,type,title,message,created_at) SELECT user_id,submission_id,type,title,message,created_at FROM notifications WHERE id='.$ownerNotification);
    $page1 = api('notifications','GET',$ownerToken,null,['limit'=>1])[1]['data'];
    $page2 = api('notifications','GET',$ownerToken,null,['limit'=>1,'before_id'=>$page1['next_before_id']])[1]['data'];
    check(count($page1['rows']) === 1 && $page1['next_before_id'] !== null && count($page2['rows']) === 1 &&
        $page2['next_before_id'] === null && $page1['rows'][0]['id'] > $page2['rows'][0]['id'],
        'Bounded keyset pagination has stable descending IDs even for tied timestamps (TEST fixture only)');
    $pdo->prepare('UPDATE users SET is_active=0 WHERE id=?')->execute([$owner]);
    check(api('me','GET',$ownerToken)[0] === 403 && api('notifications','GET',$ownerToken)[0] === 403 &&
        api('notifications_read','POST',$ownerToken,['all'=>true])[0] === 403, 'New endpoints reject inactive accounts even with previously valid tokens');
    require __DIR__.'/employee_owner.php';
    echo "All $checks data-truth integration checks passed.\n";
} catch (Throwable $e) {
    fwrite(STDERR, "FAIL: ".($e instanceof PDOException ? 'Database setup/query failed; connection details suppressed.' : $e->getMessage())."\n");
    $exitCode = 1;
} finally {
    if (is_resource($server)) { proc_terminate($server); proc_close($server); }
    if (is_resource($log)) fclose($log);
    $pdo = null;
    if ($created && $admin && $testDatabase !== DB_NAME && preg_match('/^nexaumkm_test_[a-f0-9]{12}$/D', $testDatabase)) {
        try {
            $admin->exec('DROP DATABASE `'.$testDatabase.'`');
            echo "Isolated TEST database removed.\n";
        } catch (Throwable $e) {
            fwrite(STDERR, "TEST database cleanup failed: $testDatabase\n");
            $exitCode = 1;
        }
    }
}
exit($exitCode);
