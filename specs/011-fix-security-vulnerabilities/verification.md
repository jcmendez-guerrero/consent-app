# Verification Record: Spec 011

## Baseline (T001–T002, 2026-12-16, before any change)

- `npm ci`: OK (postinstall build OK).
- `npm audit`: **9 vulnerabilities (1 critical, 5 high, 3 moderate)**: `cross-spawn`, `dompurify`, `fast-xml-parser`,
  `minimatch`, `mssql`, `react-router`, `react-router-dom`, `tedious`, plus **`semver` 6.3.1** (moderate,
  GHSA-rfgr-cjwv-66j6, via `@babel/core` and `eslint-plugin-react`). `semver` is new since the 2026-12-15 snapshot and
  is handled under the spec's "new alerts" edge case. `minimatch` also has a third advisory, GHSA-hqmv-qgp3-jx75.
- Bundle: `du -sk dist` = **1600 KB**.
- `npm test`: 29 tests in 6 files, 29 pass, 0 fail.
- Consent PDF time: not measured in this session (needs the counter device); see T018.
- Dependabot: **16 open**: 49 low fast-xml-parser; 50 medium react-router; 52 high minimatch; 53 medium react-router; 54 medium fast-xml-parser; 55 medium react-router; 56 high react-router; 57 medium dompurify; 58 high dompurify; 59 high cross-spawn; 60 medium minimatch; 61 high cross-spawn; 62 high tedious; 63 high react-router; 64 high react-router; 65 critical cross-spawn.
- Code scanning: **enabled** (CodeQL; last analysis 2026-12-15 on `main`), **0 open** alerts.
- Secret scanning: **0 open**.

## Phase 2: removal (T003–T005)

- Deleted `server/db/tools/copy-from-sqlserver.js`, `server/db/tools/canonical.js` and `tests/unit/copy-canonical.test.mjs`; nothing else imports them.
- `npm uninstall mssql`: `npm ls mssql tedious` is empty.
- `DEPLOYMENT.md`: removed the `job_run server/db/tools/copy-from-sqlserver.js` commands (§ 5.7, § 5.10), the `verify` exit-code remark (§ 5.6) and the `verify` rollback; added a note that the tool was removed in spec 011. The remaining `mssql` mentions are explanatory comments in `server/db/pool.js`.

## Phases 3–4: dependencies (T006–T012)

- `package.json`: `react-router-dom` `^7.18.2` → `^7.18.7`; `overrides.minimatch` `^11.0.1` → `^11.0.8`; `mssql` removed.
- `npm update` result: `cross-spawn` 7.1.2, `dompurify` 3.5.1, `fast-xml-parser` 5.12.1, `minimatch` 11.0.13, `react-router`/`react-router-dom` 7.18.7, `semver` 6.3.2 (plus 7.8.6).
- `npm audit`: **found 0 vulnerabilities**.
- `npm test`: 25 tests in 5 files, all pass. `npx eslint .`: clean. `npm run build`: OK (the Vite chunk-size warning was already there before the change).
- `.github/workflows/ci.yml`: removed `GHSA-g3hv-75wg-m249` from all three `allow-ghsas` lists; `GHSA-gcqx-w48m-w2h4` kept.

## Phase 5: other sources and review (T013–T018)

- T013: code scanning is enabled (CodeQL), with 0 open alerts. Secret scanning: 0 open. Nothing to fix or dismiss.
- T014/T015: read-only review of `server/` (index, middleware, routes, db, lib). **No critical or high findings, so T016 made no code change.** Medium/low findings for the PR description:
  - MEDIUM: no authorization inside the app. Every `/api/*` route relies on Container Apps authentication (Easy Auth) in
    front of it. `auth.js` only reads `X-MS-CLIENT-PRINCIPAL-NAME`, so the header can be spoofed if the container is
    ever reachable without the ingress. Fix: keep "require authentication" on, enable "Assignment required" on the
    enterprise app, and optionally add a `requireUser` middleware.
  - MEDIUM: `server/middleware/errorHandler.js:22-25` returns `err.message` for every non-DB error, including 500s from Blob or SiWeb360 (it can include upstream text), and logs the full error object. Fix: generic message for status ≥ 500; log only name and code.
  - LOW: no security headers (no helmet/CSP/HSTS/frame-ancestors; `X-Powered-By` is on).
  - LOW: `server/lib/siweb360.js:17-28` error messages include the search query (DNI/email/name) and up to 500 characters of the response body, and these are logged (`lib/siweb360.js:208,244`, `routes/siweb360.js:73`).
  - LOW: `/api/siweb360/resolve` accepts any `contact_id` matching the pattern, not only the ids the search returned.
  - LOW: the upload type check trusts the client mimetype (`consentimientos.js:20-24`); multer's size error reaches the client as a 500.
  - LOW: the tablet endpoint does not check that the signatures are PNG strings; expiry slides on every GET; the in-memory rate-limit store is per replica.
  - LOW: the comment at `server/index.js:20-22` says "App Service"; `trust proxy` 1 is right for the single Container Apps ingress.
  - No finding: SQL injection (all values are parameters), signing-token entropy, hashing and replay, session ownership, blob path traversal, mass assignment, hardcoded secrets.
- T017: tests, lint and build pass after the review (no code change). Bundle: 1600 KB, the same as the baseline (0 %).
- T018: local run (PostgreSQL `consent_ui_010`, auth header added by a local proxy), desktop browser with mouse:
  - Pass: dashboard loads; every hash route (including trailing `/` and the ids in `entrega/:id` and `visita/:id/incidencias`) opens its screen. An unknown route shows a blank page; that was already the case (no catch-all route).
  - Pass: full remote-signing consent (QR session → tablet link → clauses → tutor signature → shop signature → counter receives it and opens Ingreso). The saved record has both signatures, `LEGAL_VERSION` 2026-11-10.1, a 64-character SHA-256 hash and `autoriza_fotos=false`.
  - Pass: consent PDF generated in the browser in 78–89 ms (about 4.1 MB, both signatures), under 3 s.
  - Pass: consent guard. The UI marks a pet without consent "Sin consentimiento"; `POST /api/visitas` for it returns 409, and so does a pet whose consent was just revoked.
  - Pass: ARCO+: revoke 204, export 200, delete 204 (client, pet and consent rows gone).
  - Pass: rate limit returns 429 after the limit. Recovery was checked by restarting the process (in-memory store), not by waiting out the 15-minute window.
  - **Not done here:** Ficha de Ingreso and Ficha de Entrega walked through end to end in the UI; signing on the real counter tablet; SiWeb360 CRM sync (no API key locally); a PDF time on the counter device.

## Polish (T019–T020)

- T019: `git diff main -- src/lib/legal.js` is empty, so `LEGAL_VERSION` is unchanged.

### PR description draft (T020)

**fix: close all open vulnerabilities and Dependabot alerts; remove mssql (spec 011)**

- Closes Dependabot #49, #50, #52–#65 (1 critical, 8 high, 6 medium, 1 low) and the new `semver` audit finding. `npm audit`: 9 → 0.
- Removes `mssql` (and `tedious`) with the finished SQL Server → PostgreSQL copy tool, its unit test, and its commands in `DEPLOYMENT.md`.
- Raises the minimum versions (`react-router-dom ^7.18.7`, `overrides.minimatch ^11.0.8`); everything else comes from the lockfile, all within the existing ranges.
- CI: drops the stale `minimatch` exception (GHSA-g3hv-75wg-m249).
- Security review of `server/`: no critical/high findings; medium/low findings are listed above, as follow-ups.
- Bundle size unchanged (1600 KB). Code scanning and secret scanning: 0 open.
- Constitution gates: spec ✅; constitution ✅; legal ✅ (`legal.js` untouched); browser ✅ partly (see T018: Ingreso/Entrega in the UI and the counter device still to do); build ✅.
