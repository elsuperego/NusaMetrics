<?php
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}
if (!isset($pdo, $environment, $migration, $checks)) {
    fwrite(STDERR, "Run php backend/tests/data_truth.php to execute this suite in an isolated database.\n");
    exit(1);
}

$registration = ['role'=>'employee', 'email'=>'registered-employee@example.test', 'password'=>'Test-only-password'];
foreach ([null, 0, -1, 'abc', 1.5, true, [], '4294967296'] as $invalidId) {
    check(api('register', 'POST', null, $registration + ['owner_id'=>$invalidId, 'umkm_name'=>'Legacy unique'])[0] === 400,
        'Employee registration rejects missing or nonpositive/noninteger/out-of-range owner_id without name fallback');
}
foreach ([4294967295, $employee, $owner] as $invalidOwnerId) {
    check(api('register', 'POST', null, $registration + ['owner_id'=>$invalidOwnerId])[0] === 422,
        'Employee registration rejects nonexistent, non-owner, or inactive owner');
}
foreach ([['role'=>'admin'], ['role'=>[]], ['email'=>'invalid'], ['email'=>[]], ['password'=>'short'], ['password'=>[]]] as $invalid) {
    check(api('register', 'POST', null, array_replace($registration + ['owner_id'=>$legacyOwner], $invalid))[0] === 422,
        'Registration validates role, email format, and minimum password at the backend boundary');
}
check(api('register', 'POST', null, ['role'=>'owner','email'=>'no-name@example.test','password'=>'Test-only-password'])[0] === 422,
    'Owner registration requires a valid business name');

$ownerPayload = ['role'=>'owner', 'email'=>'new-owner@example.test', 'password'=>'Test-only-password',
    'umkm_name'=>'Registered business', 'lokasi'=>'Owner city', 'sektor'=>'Owner sector', 'omzet'=>1234567];
[$status, $response] = api('register', 'POST', null, $ownerPayload);
$newOwnerProfile = $response['data'];
$newOwner = $newOwnerProfile['user_id'];
$newOwnerToken = $newOwnerProfile['token'];
check($status === 200 && $newOwner > 0 && $newOwnerProfile['owner_id'] === null &&
    $newOwnerProfile['umkm_name'] === $ownerPayload['umkm_name'] && $newOwnerProfile['lokasi'] === 'Owner city' &&
    $newOwnerProfile['sektor'] === 'Owner sector' && (int)$newOwnerProfile['omzet'] === 1234567 &&
    api('me', 'GET', $newOwnerToken)[0] === 200,
    'Existing owner two-step profile payload still registers and authenticates immediately');
check(api('register', 'POST', null, $ownerPayload)[0] === 409, 'Registration preserves duplicate email rejection');
check(api('register', 'POST', null, array_replace($ownerPayload, ['email'=>'duplicate-name@example.test']))[0] === 409,
    'Registration preserves duplicate owner business rejection');

$directory = api('umkm_owners');
$directoryRows = $directory[1]['data']['rows'];
$directoryIds = array_column($directoryRows, 'id');
check($directory[0] === 200 && in_array($newOwner, $directoryIds, true) && !in_array($owner, $directoryIds, true) &&
    !in_array($employee, $directoryIds, true), 'Public dropdown includes active owners only');
foreach ($directoryRows as $row) {
    if (array_keys($row) !== ['id','umkm_name','lokasi']) throw new RuntimeException('Owner directory exposes unexpected fields.');
}
check(true, 'Public owner directory allows only id, umkm_name, lokasi (no email or omzet)');

[$status, $response] = api('register', 'POST', null, $registration + ['owner_id'=>$newOwner,
    'umkm_name'=>['tampered'], 'lokasi'=>['tampered'], 'sektor'=>['tampered'], 'omzet'=>999999999]);
$newEmployeeProfile = $response['data'];
$newEmployee = $newEmployeeProfile['user_id'];
$newEmployeeToken = $newEmployeeProfile['token'];
check($status === 200 && $newEmployee !== $newOwner && $newEmployeeProfile['owner_id'] === $newOwner &&
    $newEmployeeProfile['email'] === $registration['email'] && $newEmployeeProfile['role'] === 'employee' &&
    $newEmployeeProfile['umkm_name'] === 'Registered business' && $newEmployeeProfile['lokasi'] === 'Owner city' &&
    $newEmployeeProfile['sektor'] === 'Owner sector' && (int)$newEmployeeProfile['omzet'] === 1234567,
    'Employee one-step registration ignores all tampered browser business data and returns personal identity plus owner profile/token');
check(api('me', 'GET', $newEmployeeToken)[1]['data']['user_id'] === $newEmployee &&
    api('notifications', 'GET', $newEmployeeToken)[0] === 200,
    'Employee registration token immediately authenticates without a second login');
$storedEmployee = $pdo->query('SELECT * FROM users WHERE id='.$newEmployee)->fetch();
check($storedEmployee['umkm_name'] === 'Registered business' && $storedEmployee['lokasi'] === 'Owner city' &&
    $storedEmployee['sektor'] === 'Owner sector' && (int)$storedEmployee['omzet'] === 1234567 &&
    (int)$storedEmployee['owner_id'] === $newOwner && password_verify($registration['password'], $storedEmployee['password_hash']),
    'Persisted employee business data comes exclusively from selected owner');
[$status, $ownerForm] = api('submit', 'POST', $newOwnerToken, answers('owner', 2));
$newOwnerSubmission = $ownerForm['data']['submission_id'];
check($status === 200 && api('submit', 'POST', $newEmployeeToken, answers('employee', 3))[0] === 200,
    'Registered employee can submit to the selected owner');

$pdo->prepare('UPDATE users SET umkm_name=?,lokasi=?,sektor=?,omzet=? WHERE id=?')->execute(
    ['Renamed registered business','Changed city','Changed sector',7654321,$newOwner]);
$me = api('me', 'GET', $newEmployeeToken)[1]['data'];
[$status, $loggedIn] = api('login', 'POST', null, ['email'=>$registration['email'],'password'=>$registration['password'],'role'=>'employee']);
check($status === 200 && $me['user_id'] === $newEmployee && $me['email'] === $registration['email'] &&
    $me['role'] === 'employee' && $me['owner_id'] === $newOwner && $me['umkm_name'] === 'Renamed registered business' &&
    $me['lokasi'] === 'Changed city' && $me['sektor'] === 'Changed sector' && (int)$me['omzet'] === 7654321 &&
    $loggedIn['data']['umkm_name'] === $me['umkm_name'] && $loggedIn['data']['lokasi'] === $me['lokasi'] &&
    $loggedIn['data']['sektor'] === $me['sektor'] && $loggedIn['data']['omzet'] === $me['omzet'] &&
    $loggedIn['data']['user_id'] === $newEmployee && $loggedIn['data']['email'] === $registration['email'],
    'me and login dynamically reflect owner business edits/rename while retaining employee identity');
check($pdo->query('SELECT * FROM users WHERE id='.$newEmployee)->fetch() === $storedEmployee,
    'Profile reads and owner edits never rewrite employee records');

$secondEmployee = fixtureUser($pdo, 'Registered business', 'employee', 'rename-employee@example.test', $newOwner);
// Old token shape has no owner_id and deliberately stale name and role claims.
$encode = static function (string $value): string { return rtrim(strtr(base64_encode($value), '+/', '-_'), '='); };
$header = $encode(json_encode(['alg'=>'HS256','typ'=>'JWT']));
$payload = $encode(json_encode(['user_id'=>$secondEmployee, 'email'=>'stale@example.test', 'role'=>'owner',
    'umkm_name'=>'Registered business', 'exp'=>time()+3600]));
$oldToken = $header.'.'.$payload.'.'.$encode(hash_hmac('sha256', $header.'.'.$payload, $environment['JWT_SECRET'], true));
$decoy = fixtureUser($pdo, 'Registered business', 'owner', 'decoy@example.test');
$decoyToken = login('decoy@example.test');
$decoyForm = api('submit', 'POST', $decoyToken, answers('owner', 1))[1]['data']['submission_id'];
$decoyBefore = $pdo->query('SELECT * FROM submissions WHERE id='.$decoyForm)->fetch();
$unlinked = fixtureUser($pdo, 'Renamed registered business', 'employee', 'unlinked-scores@example.test');
$pdo->prepare('INSERT INTO submissions (user_id,role,score_ov,score_ldi,score_weq) VALUES (?,"employee",1,1,1)')->execute([$unlinked]);
[$status, $secondForm] = api('submit', 'POST', $oldToken, answers('employee', 5));
$renamedAggregate = $pdo->query('SELECT * FROM submissions WHERE id='.$newOwnerSubmission)->fetch();
check($status === 200 && (int)$pdo->query('SELECT user_id FROM submissions WHERE id='.(int)$secondForm['data']['submission_id'])->fetchColumn() === $secondEmployee &&
    (float)$renamedAggregate['score_ov'] === 0.8 && (float)$renamedAggregate['score_ldi'] === 0.8 && (float)$renamedAggregate['score_weq'] === 0.8 &&
    $pdo->query('SELECT * FROM submissions WHERE id='.$decoyForm)->fetch() === $decoyBefore,
    'Old token after rename uses DB identity and stable owner_id; aggregates linked employees only, never same-name decoy/unlinked rows');

$backfilledToken = login('legacy-employee@example.test');
check(api('me', 'GET', $backfilledToken)[1]['data']['owner_id'] === $legacyOwner,
    'Backfilled account logs in using its preserved password and linked business');
check(api('submit', 'POST', login('legacy-owner@example.test'), answers('owner', 2))[0] === 200 &&
    api('submit', 'POST', $backfilledToken, answers('employee', 3))[0] === 200,
    'Unambiguously backfilled legacy accounts retain submission behavior');
foreach (['ambiguous@example.test','unmatched@example.test','blank-employee@example.test'] as $legacyEmail) {
    [$status,$failure] = api('login', 'POST', null, ['email'=>$legacyEmail,'password'=>'Test-only-password']);
    check($status === 409 && strpos($failure['message'], 'dukungan') !== false && !isset($failure['data']['token']),
        'Unresolved legacy account explicitly requests support without arbitrary owner selection');
}
$payload = $encode(json_encode(['user_id'=>$unmatchedEmployee, 'role'=>'employee', 'umkm_name'=>'Legacy unique', 'exp'=>time()+3600]));
$unmatchedToken = $header.'.'.$payload.'.'.$encode(hash_hmac('sha256', $header.'.'.$payload, $environment['JWT_SECRET'], true));
check(api('me','GET',$unmatchedToken)[0] === 409 && api('submit','POST',$unmatchedToken,answers('employee',3))[0] === 409,
    'Unmatched legacy JWT cannot bypass explicit owner linkage on me or submit');

$beforeUnavailable = $pdo->query('SELECT * FROM users WHERE id='.$newEmployee)->fetch();
$pdo->exec('UPDATE users SET is_active=0 WHERE id='.$newOwner);
check(api('me','GET',$newEmployeeToken)[0] === 403 && api('submit','POST',$oldToken,answers('employee',3))[0] === 403 &&
    api('login','POST',null,['email'=>$registration['email'],'password'=>$registration['password']])[0] === 403 &&
    api('register','POST',null,array_replace($registration,['email'=>'inactive-owner-new@example.test','owner_id'=>$newOwner]))[0] === 422 &&
    $pdo->query('SELECT * FROM users WHERE id='.$newEmployee)->fetch() === $beforeUnavailable,
    'Inactive linked owner fails login/me/submit/registration explicitly, without stale profile or account rewrites');
$pdo->exec('UPDATE users SET is_active=1, role="employee" WHERE id='.$newOwner);
check(api('me','GET',$newEmployeeToken)[0] === 403, 'Linked row that is no longer an owner cannot supply business data');
$pdo->exec('UPDATE users SET role="owner" WHERE id='.$newOwner);
try {
    $pdo->exec('DELETE FROM users WHERE id='.$legacyOwner);
    check(false, 'Owner deletion must be restricted');
} catch (PDOException $e) {
    check($e->getCode() === '23000', 'Owner foreign key restricts deletion of referenced owner');
}
try {
    $pdo->exec('UPDATE users SET owner_id=4294967295 WHERE id='.$newEmployee);
    check(false, 'Invalid owner reference must be rejected');
} catch (PDOException $e) {
    check($e->getCode() === '23000', 'Owner foreign key rejects dangling references');
}

check(command($migration, $environment) === 0 &&
    (int)$pdo->query('SELECT owner_id FROM users WHERE id='.$unlinked)->fetchColumn() === $newOwner,
    'Migration rerun can safely backfill newly introduced unambiguous legacy accounts');
$allUsersBefore = $pdo->query('SELECT * FROM users ORDER BY id')->fetchAll();
$allFormsBefore = $pdo->query('SELECT * FROM submissions ORDER BY id')->fetchAll();
$allAnswersBefore = $pdo->query('SELECT * FROM answers ORDER BY id')->fetchAll();
check(command($migration, $environment) === 0 && $pdo->query('SELECT * FROM users ORDER BY id')->fetchAll() === $allUsersBefore &&
    $pdo->query('SELECT * FROM submissions ORDER BY id')->fetchAll() === $allFormsBefore &&
    $pdo->query('SELECT * FROM answers ORDER BY id')->fetchAll() === $allAnswersBefore,
    'Migration rerun preserves established links, profiles, passwords, submissions, scores, and answers');
$pdo->exec('ALTER TABLE users MODIFY owner_id INT UNSIGNED NULL DEFAULT 1');
check(command($migration, $environment) !== 0, 'Migration rejects incompatible owner_id column');
$pdo->exec('ALTER TABLE users MODIFY owner_id INT UNSIGNED NULL DEFAULT NULL');
$pdo->exec('ALTER TABLE users DROP FOREIGN KEY fk_users_owner');
$pdo->exec('ALTER TABLE users ADD CONSTRAINT fk_users_owner FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE');
check(command($migration, $environment) !== 0, 'Migration rejects owner foreign key with unsafe delete rule');
$pdo->exec('ALTER TABLE users DROP FOREIGN KEY fk_users_owner');
$pdo->exec('ALTER TABLE users ADD CONSTRAINT fk_users_owner FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE');
$pdo->exec('ALTER TABLE users ADD INDEX test_owner_reference (owner_id)');
$pdo->exec('ALTER TABLE users DROP INDEX idx_users_owner_id');
$pdo->exec('ALTER TABLE users ADD INDEX idx_users_owner_id (role,owner_id)');
check(command($migration, $environment) !== 0, 'Migration rejects incompatible owner index');
$pdo->exec('ALTER TABLE users DROP INDEX idx_users_owner_id');
$pdo->exec('ALTER TABLE users ADD INDEX idx_users_owner_id (owner_id)');
check(command($migration, $environment) === 0, 'Migration succeeds again after incompatible schema is repaired');
