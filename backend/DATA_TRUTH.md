# Data-truth backend changes

Only `backend/**` is in scope. Existing scores, weights, category thresholds, validated population, and historical rows are not repaired or reconstructed.

## Migration and rollout

Run the additive migration **before** deploying the updated submission handler:

```sh
C:/xampp/php/php.exe backend/migrate.php --database=nexaumkm --apply
```

The database argument must exactly match the configured `DB_NAME`. For another deployment, supply its actual configured name. The runner is CLI-only and applies `migrations/001_notifications.sql` and `migrations/002_employee_owner.sql`, never the full `database.sql`. It checks parent ID types/engines and verifies columns, indexes, foreign keys, and InnoDB. It refuses incompatible existing definitions rather than silently replacing them. **The runner is mandatory for fresh installs too**, after importing `database.sql`, which intentionally retains the baseline users definition.

The employee migration adds nullable `users.owner_id INT UNSIGNED`, index `idx_users_owner_id (owner_id)`, and self-reference `fk_users_owner` to `users.id`, with `ON DELETE RESTRICT ON UPDATE CASCADE`. Existing non-null links are never replaced. It backfills only employees whose nonempty, case-insensitive trimmed business name matches exactly one owner across all owners, including inactive accounts. Ambiguous, empty, and missing matches remain null. Matching uses the database's existing collation. A unique inactive owner may be linked, but runtime access still fails explicitly until that owner is active. Backfill batches contain at most 500 employee rows; only `owner_id` changes, with `updated_at` explicitly preserved. Passwords, business fields, scores, submissions, answers, and logs remain untouched. Output includes only aggregate linked/unresolved counts, not account identifiers or names. Reruns can link newly introduced unambiguous legacy rows; otherwise they preserve existing data and create no events.

The new table has `id`, `user_id`, `submission_id`, `type`, `title`, `message`, `created_at`, and nullable `read_at`. Indexes `(user_id, read_at, id)` and `(user_id, id)` support unread and ordered feed queries. References to users/submissions use restrictive deletion. New notification timestamps are UTC `DATETIME(6)` values written with `UTC_TIMESTAMP(6)`, not the connection's local clock.

DDL implicitly commits on MySQL/MariaDB. Table creation and users column/index/foreign-key additions are not a transactional schema rollback; metadata locks, index builds, and foreign-key validation may block writers. Use a maintenance window appropriate to database size. Stop legacy employee-registration writers during rollout: they do not set `owner_id`. Deploy migration before the new API, then verify unresolved counts and resolve those accounts through support using independently verified owner identity. If verification fails, additive DDL or completed link batches may already have committed; repair the incompatible schema and rerun. For application rollback, retain the additive schema and links; do not drop real data or resume name-based writers without planning a subsequent backfill.

## Common HTTP contract

Base URL: `/backend/api.php?action=<action>`. Authenticated endpoints use `Authorization: Bearer <token>`.

Every JSON response has exactly this envelope:

```text
{ success: boolean, message: string, data: object | null }
```

Successful GET responses and `notifications_read` return HTTP 200, `success: true`, and `message: ""`. Data shapes below use type notation, not sample/fabricated records. Existing PDO/MySQL serialization is retained: DECIMAL/rounded aggregate fields are decimal strings or null; SQL integer fields are JSON integers. Explicitly calculated PHP values and standard deviations are JSON numbers. Unsigned BIGINT `omzet` is an integer unless it exceeds PHP's integer range, in which case PDO returns an integer string.

## GET me

Authenticated current database profile, never JWT profile claims or password/token fields:

```text
data: {
  user_id: integer,
  umkm_name: string,
  email: string,
  role: "owner" | "employee",
  lokasi: string | null,
  sektor: string | null,
  omzet: integer | integer-string | null,
  is_active: boolean,
  owner_id: integer | null
}
```

No profile timestamps are added, avoiding assumptions about legacy local DATETIME values. Missing/deleted user: HTTP 401. Inactive user: HTTP 403. Invalid/missing authentication: HTTP 401. Employee identity (`user_id`, `email`, `role`) belongs to the employee, but `umkm_name`, `lokasi`, `sektor`, and `omzet` are read dynamically from the linked active owner on every profile read. Owner profiles retain their own business fields. No profile read rewrites an account. A null employee link returns HTTP 409 with a request to contact support. A missing, inactive, or non-owner linked row returns HTTP 403, never stale business fields.

## Registration and login

`GET umkm_owners` is public and returns `data: { rows: [{ id: integer, umkm_name: string, lokasi: string | null }] }`, ordered by name then ID. Only active owners appear; no email, turnover, or other profile fields are exposed by this directory. The existing `umkm_detail` endpoint is not expanded or used by this flow.

`POST register` employee JSON requires `role: "employee"`, valid `email`, string `password` of at least 8 characters, and positive `owner_id` (unsigned INT range; decimal integer strings also accepted). Missing/malformed/out-of-range owner IDs return HTTP 400. A nonexistent ID, employee ID, or inactive owner returns HTTP 422. Name-only employee clients are intentionally rejected: there is no fallback. Browser-supplied business fields are ignored, even when malformed. All four business fields are derived from the selected active owner. No invite, approval, or second business-profile step is introduced.

Owner registration retains its existing payload: `role: "owner"`, `email`, `password`, `umkm_name`, optional `lokasi`, `sektor`, `omzet`. A missing role retains the existing owner default; any supplied role must be exactly owner or employee. Email format/length and password minimum are enforced for both roles (HTTP 422); owner names must contain 2..150 characters after trimming. Duplicate emails and duplicate owner business names retain HTTP 409 behavior.

Successful registration and login return HTTP 200 and `data: { token: string, ...meProfile }`. Registration is immediately authenticated using the returned token. Employee login uses the employee's own email/password and resolves the current owner profile, with the same 409/403 linkage errors as `me`. `owner_id` and `is_active` are additive profile fields; tokens remain signed with the existing format and expiration.

## GET notifications

Query parameters:

- `limit`: integer 1..100, default 20. Invalid values return HTTP 400, not silent coercion.
- `before_id`: optional positive integer within PHP integer range, exclusive cursor.

```text
data: {
  rows: [{
    id: integer,
    user_id: integer,
    submission_id: integer,
    type: "submission_submitted",
    title: "Formulir tersimpan",
    message: "Formulir Anda berhasil disimpan.",
    created_at: string,
    read_at: string | null
  }],
  unread_count: integer,
  limit: integer,
  next_before_id: integer | null
}
```

Rows are the authenticated user's only, ordered by descending ID. `next_before_id` is the last returned ID only when another row exists, otherwise null. Pass it as `before_id` to fetch the next page. Timestamps use `YYYY-MM-DDTHH:mm:ss.ffffffZ` (UTC). `unread_count` covers the user's entire feed, independent of pagination. An empty feed is `rows: []`, `unread_count: 0`, `next_before_id: null`. Other users cannot be selected by a request parameter. Deleted/inactive users have the same 401/403 behavior as `me`.

The list and unread count are separate database reads; concurrent submissions or read acknowledgements can change the count between them.

## POST notifications_read

JSON body is either `{ "all": true }` or `{ "id": <positive integer> }`. A decimal integer string is also accepted for `id`. Mixed selectors, absent selectors, false/string-valued `all`, and invalid IDs return HTTP 400. Invalid/non-array JSON returns HTTP 400.

```text
data: { updated: integer }
```

Only the authenticated user's unread rows are updated. `read_at` is written once in UTC and retained on repeats. Unknown IDs, another user's IDs, and already-read IDs return HTTP 200 with `updated: 0`; this does not reveal whether another user's ID exists. There is no client-supplied user selector.

## POST submit

Submission resolves current identity, role, and active business relationship from the database, never JWT profile claims or browser business fields. Older unexpired tokens without `owner_id` remain usable for linked accounts. Employee owner-submission lookup uses the linked owner's `user_id`; employee factor aggregation joins `users.owner_id` to that same stable ID. Owner renames and duplicate display names cannot redirect submissions. Unlinked legacy accounts return HTTP 409 requesting support; unavailable/inactive owners return HTTP 403. Existing request/answer validation and response fields remain:

```text
data: {
  submission_id: integer,
  scores: object,
  composite: { composite: number, scoreOn5: number, category: string } | null,
  warnings: array
}
```

Successful message: `Formulir berhasil disimpan.` For employees, `submission_id` now correctly identifies the new employee header. Employee answers and validation logs reference that same ID, using plain inserts rather than overwriting the owner's answers. Employee `scores`/`composite` in the response still describe the existing combined owner calculation; the score schema, rounding, averaging, and weights are unchanged. Employee headers still have `validation_pass = 0`; owner aggregate headers remain the validated population.

Owner `scores` has keys `INS`, `ECT`, and `OPS`. Each value is `{ rawMean: number | null, normScore: number | null, scoreOn5: number | null, completionPct: number, answered: integer, total: integer }`. Employee response `scores` has keys `INS`, `OPS`, `ECT`, `OV`, `LDI`, and `WEQ`; each value is `{ normScore: number | decimal-string | null, scoreOn5: number | null }`. Owner factor values in that combined employee response retain their existing PDO decimal representation. Warnings are objects `{ field: string | null, factor: string, code: string, message: string }`.

Exactly one self-notification is inserted for a newly accepted owner or employee form, inside the same transaction as its header, answers, logs, and any owner aggregate update. Failure to insert the notification rolls back the entire transaction. There is no owner-notification fanout for employee aggregation, no generic status notification, and no event for login, reads, registration, rejected/duplicate forms, migration, or past submissions.

Existing rejected-owner persistence and one-submission restriction remain unchanged: a rejected owner attempt can prevent a later retry. No old misattributed answers/logs are moved or reconstructed.

## GET umkm_list

Authentication and `validation_pass = 1` filtering remain unchanged. `search` retains the existing SQL LIKE match across UMKM name, location, and sector. Ordering is submission time ascending with submission ID as a deterministic tie breaker.

`limit`: integer 1..100, default 15. `offset`: integer >= 0 within PHP integer range, default 0. Invalid pagination returns HTTP 400.

```text
data: {
  rows: [{
    submission_id: integer,
    umkm_name: string,
    lokasi: string | null,
    sektor: string | null,
    role: "owner" | "employee",
    score_ins: decimal-string | null,
    score_ov: decimal-string | null,
    score_ldi: decimal-string | null,
    score_weq: decimal-string | null,
    score_ops: decimal-string | null,
    score_ect: decimal-string | null,
    score_composite: decimal-string | null,
    score_on_5: decimal-string | null,
    health_category: string | null,
    submitted_at: string,
    omzet: integer | integer-string | null
  }],
  total: integer,
  limit: integer,
  offset: integer
}
```

Factor values are the stored normalized scores, not estimates derived from the composite. `submission_id` is the actual underlying submission primary key. Legacy `submitted_at` formatting/timezone is unchanged; it is not mislabeled as UTC.

## GET dashboard and GET factor_averages

All existing dashboard aggregate SQL and the `v_factor_averages` view remain unchanged. No owner/employee population rules change.

```text
dashboard.data: {
  stats: {
    total_umkm: integer,
    total_valid: decimal-string | null,
    avg_score_pct: decimal-string | null,
    best_score: decimal-string | null,
    worst_score: decimal-string | null,
    sehat_count: decimal-string | null
  },
  factor_averages: {
    avg_ins: decimal-string | null,
    avg_ov: decimal-string | null,
    avg_ldi: decimal-string | null,
    avg_weq: decimal-string | null,
    avg_ops: decimal-string | null,
    avg_ect: decimal-string | null,
    avg_composite: decimal-string | null,
    total_submissions: integer,
    avg_ins_5: number | null,
    avg_ov_5: number | null,
    avg_ldi_5: number | null,
    avg_weq_5: number | null,
    avg_ops_5: number | null,
    avg_ect_5: number | null
  },
  category_counts: [{ health_category: string | null, count: integer }],
  factor_stddev: {
    stddev_ins: number | null,
    stddev_ov: number | null,
    stddev_ldi: number | null,
    stddev_weq: number | null,
    stddev_ops: number | null,
    stddev_ect: number | null
  }
}
```

`factor_averages.data` is exactly the `factor_averages` object above. Derived `avg_*_5` fields now remain null when the source average is null, instead of fabricating zero. Category counts group the stored `health_category` of validated submissions, including a null group if present; absent categories are omitted, not invented. Empty population gives `category_counts: []`.

`factor_stddev` uses `STDDEV_POP` on stored normalized factor scores in the same validated population. SQL ignores null scores. No observed scores gives null; a single score gives zero. These are population deviations on the 0..1 scale, not sample deviations or 0..5 values.

## Verification

```sh
C:/xampp/php/php.exe backend/tests/data_truth.php
C:/xampp/php/php.exe -l backend/api.php
C:/xampp/php/php.exe -l backend/migrate.php
C:/xampp/php/php.exe -l backend/tests/data_truth.php
C:/xampp/php/php.exe -l backend/tests/employee_owner.php
```

The integration runner creates a random `nexaumkm_test_<12 hex digits>` database, uses only four empty test table definitions and two views extracted from the schema file, and runs the additive migration there. It never imports the full schema file or copies live users/submissions. The subprocess API uses that database and a fresh test signing secret. All fixture inserts, simulated failures, and pagination fixtures target TEST only. The runner stops its temporary loopback server and drops that exact test database in `finally`.

Requires PHP CLI, PDO MySQL, `proc_open`, loopback access, and database privileges for CREATE/DROP DATABASE and CREATE TRIGGER. If setup is denied, it fails rather than falling back to the live database. A hard process kill can leave a test database requiring manual cleanup.

Checks cover authentication, current profile/secret allowlist, inactive users, empty feeds, UTC timestamps, own-user read/write isolation, bounded cursor pagination, idempotent mark-read, invalid input, accepted/rejected/duplicate forms, correct employee IDs/answers/logs, legacy owner answer/log preservation, unchanged score aggregation/population, real category counts/deviations/null averages, migration target safeguards/reruns/schema incompatibility, and full rollback on notification failures.

## Remaining limits

Existing concurrent-submission and concurrent-employee aggregation races are not changed or load-tested here. Existing tokens remain stateless on other older endpoints, while profile, notification, and submission paths check the current active user. Offset-based UMKM pagination retains its existing concurrent-insert drift. Historical overwritten employee answers cannot be recovered from their current rows. Frontend consumption and visual behavior are outside this write set. No historical timeline endpoint or synthetic history data is added.
