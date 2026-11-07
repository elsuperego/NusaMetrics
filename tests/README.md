# Data-backed dashboard checks

Run from the project root with XAMPP/MySQL available.

## Backend integration

```sh
C:/xampp/php/php.exe backend/tests/data_truth.php
```

Creates a randomly named isolated TEST database, exercises real HTTP endpoints and transactions, and removes the test database/server afterward. It does not insert fixtures into the configured application database. Requires CREATE/DROP DATABASE and CREATE TRIGGER privileges. See `backend/DATA_TRUTH.md` for migration rollout and endpoint contracts.

## Browser integration

```sh
node tests/browser-data.cjs
```

Requires Node 22+ with global WebSocket, Chrome, and the application HTML/assets served by Apache. Defaults:

- `APP_URL`: `http://localhost/NexaUMKM/src/html/index.html`
- `CHROME_PATH`: `C:/Program Files/Google/Chrome/Application/chrome.exe`
- Optional `SCREENSHOT_DIR`: an existing output directory.

The test launches a temporary headless Chrome profile. CDP intercepts **all** application API requests and responds with explicit TEST fixtures, never live records. Database writes are not made. This isolates browser behavior from credentials and existing application data; backend correctness is tested separately above. It is not an end-to-end test against the live database.

Covers complete pagination beyond 100 rows, actual category counts, null/zero handling, stored-factor mapping, HTML escaping, data-derived distributions/outliers/exports, notification cursor/read state, stale-request protection, settings/form/navigation, and ten pages at widths 320, 390, 768, 1024 and 1440. Empty feeds/data and API errors are tested separately, including recovery. The existing index-based quartile calculation is retained; backend scoring weights and category thresholds are not changed.

Tests bound their own subprocesses and remove their temporary Chrome profiles. If the parent process is forcibly killed, a test process/profile may require manual cleanup.
