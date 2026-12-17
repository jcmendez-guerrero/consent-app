# Tasks: Fix Open Security Vulnerabilities and Dependabot Alerts

**Input**: Design documents from `specs/011-fix-security-vulnerabilities/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/unchanged-interfaces.md](./contracts/unchanged-interfaces.md), [quickstart.md](./quickstart.md)

**Tests**: The spec asks for no new test suite. New unit tests are written only for non-trivial security fixes from the review (T016), following the existing `node --test` style in `tests/unit/`.

**Organization**: One phase per user story. All `npm` and `gh` commands run from the repository root; every `gh` command needs `export GH_TOKEN="$GH_TOKEN_OLD"` first.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on unfinished tasks)
- **[Story]**: US1, US2 or US3, as in spec.md

---

## Phase 1: Setup (Baseline)

**Purpose**: Record the "before" numbers that later checks compare against. Do this on the current branch before any change.

- [X] T001 Run `npm ci`, then record in `specs/011-fix-security-vulnerabilities/verification.md` (new file): `npm audit` summary (expect 8 packages: 1 critical, 5 high, 2 moderate), the bundle size from `du -sk dist`, the `npm test` result (6 test files), and the consent PDF generation time (one Consentimiento Informado PDF, timed in the browser on the counter device)
- [X] T002 [P] Record the open Dependabot alerts in `specs/011-fix-security-vulnerabilities/verification.md` with `gh
  api 'repos/{owner}/{repo}/dependabot/alerts?state=open&per_page=100' --jq '.[] | [.number,
  .security_advisory.severity, .dependency.package.name] | @tsv'` (expect 16: #49, #50 and #52–#65; 1 critical, 8 high,
  6 medium, 1 low), and record whether code scanning is enabled (`gh api
  'repos/{owner}/{repo}/code-scanning/alerts?per_page=1'`: an error saying no analysis found means it is off) and the
  open secret-scanning count

---

## Phase 2: Foundational (Blocking)

**Purpose**: Remove the dead SQL Server migration path first, so the lockfile refresh in US1 starts from a manifest without `mssql`.

- [X] T003 Delete `server/db/tools/copy-from-sqlserver.js`, `server/db/tools/canonical.js` and `tests/unit/copy-canonical.test.mjs`; confirm nothing else imports them with `grep -rn "db/tools\|canonical.js" server src tests` (expect no hits)
- [X] T004 Run `npm uninstall mssql` to update `package.json` and `package-lock.json`; confirm `npm ls mssql tedious` prints `(empty)`
- [X] T005 [P] In `DEPLOYMENT.md`, remove the commands that run the removed tool: the sentence at about line 420
  (`Comprobación: job_run server/db/tools/copy-from-sqlserver.js verify ...`) and the two `job_run
  server/db/tools/copy-from-sqlserver.js` lines in § 5.10 (about lines 517–518). Add one line in Spanish to § 5.10
  saying the copy was done and the tool was removed in spec 011. Keep the rest of the cut-over record. Leave the
  explanatory comments in `server/db/pool.js` and `server/db/params.js` as they are.

**Checkpoint**: `grep -rn "mssql\|copy-from-sqlserver" server tests package.json DEPLOYMENT.md` finds only the comments in `server/db/pool.js` and `server/db/params.js`.

---

## Phase 3: User Story 1 - Close all critical and high-severity alerts (Priority: P1) 🎯 MVP

**Goal**: 0 critical and 0 high findings in `npm audit` and in Dependabot. Packages: `cross-spawn` (critical), `react-router`, `dompurify`, `tedious` (removed in T004), `minimatch`.

**Independent Test**: `npm audit --audit-level=high` exits 0; one consent flow, its PDF and a CRM sync behave as before.

- [X] T006 [US1] In `package.json`, raise `react-router-dom` in `dependencies` from `^7.18.2` to `^7.18.7`, and raise `overrides.minimatch` from `^11.0.1` to `^11.0.8` (research R-02)
- [X] T007 [US1] Run `npm update cross-spawn dompurify minimatch react-router react-router-dom` (no `--package-lock-only`, so `postinstall` also builds) to refresh `package-lock.json`
- [X] T008 [US1] Verify with `npm ls cross-spawn dompurify minimatch react-router react-router-dom --all` that each is at or above the version in `specs/011-fix-security-vulnerabilities/data-model.md` (expected: 7.1.2, 3.5.1, 11.0.13, 7.18.7, 7.18.7); run `npm audit --audit-level=high` and expect exit code 0
- [X] T009 [US1] Run `npm test` (5 files left), `npx eslint .` and `npm run build`; all must pass with no new warnings. If something fails because of an upgrade, make the smallest fix in the failing file and note it in `specs/011-fix-security-vulnerabilities/verification.md`

**Checkpoint**: Critical/high dependency findings are gone; the app builds and the unit tests pass.

---

## Phase 4: User Story 2 - Close all medium and low-severity alerts (Priority: P2)

**Goal**: `npm audit` reports 0 vulnerabilities of any severity. Remaining package: `fast-xml-parser` (#49 low, #54 medium); the medium `react-router` and `minimatch` alerts were already closed by US1.

**Independent Test**: `npm audit` prints `found 0 vulnerabilities`; build and lint pass.

- [X] T010 [US2] Run `npm update fast-xml-parser` to refresh `package-lock.json`; verify `npm ls fast-xml-parser --all` shows ≥ 5.12.1 under `@azure/core-xml`
- [X] T011 [US2] Run `npm audit` and expect `found 0 vulnerabilities`; record the output in `specs/011-fix-security-vulnerabilities/verification.md`
- [X] T012 [P] [US2] In `.github/workflows/ci.yml`, remove `GHSA-g3hv-75wg-m249` from all three `allow-ghsas` lists (keep `GHSA-gcqx-w48m-w2h4`) and update the comment above the job if it lists the exceptions (research R-04)

**Checkpoint**: The local audit is clean and CI no longer hides the old `minimatch` advisory.

---

## Phase 5: User Story 3 - Check every other vulnerability source and prove no regression (Priority: P3)

**Goal**: Code scanning, secret scanning and a review of the server's own code are checked; critical/high review findings are fixed; key flows are verified by hand.

**Independent Test**: Every finding is recorded in `verification.md` as fixed or listed; quickstart § 5 passes completely.

- [X] T013 [US3] Using the result from T002, record in `specs/011-fix-security-vulnerabilities/verification.md` whether
  code scanning is enabled. If it has open alerts, fix or dismiss each with a written reason (FR-005). If it is off,
  write "follow-up: enable code scanning" (do not change repository settings). If the secret-scanning count from T002 is
  above 0, rotate or remove each exposed secret, or dismiss it with a written reason
- [X] T014 [P] [US3] Review `server/index.js` (`trust proxy` 1, `express.json` 5 MB limit, security headers),
  `server/middleware/auth.js`, `server/middleware/rateLimiter.js` and `server/middleware/errorHandler.js` for auth
  bypass, spoofable client IP in rate limiting, and error responses that leak internals; record each finding with
  severity and file:line in `specs/011-fix-security-vulnerabilities/verification.md`
- [X] T015 [P] [US3] Review `server/routes/*.js` (especially the multer upload in `consentimientos.js`, remote signing
  in `firma.js`, session ownership in `registrosCombinados.js`, and outbound calls and secrets in `siweb360.js`) and the
  query building in `server/db/` for SQL injection, missing ownership checks (IDOR), missing upload size/type limits,
  and secrets in logs; record each finding with severity and file:line in
  `specs/011-fix-security-vulnerabilities/verification.md`
- [X] T016 [US3] Fix every critical/high finding from T014–T015 with the smallest change in the file concerned. Add a `node --test` case in `tests/unit/` for any fix with a branch or parser. List medium/low findings for the PR description in `specs/011-fix-security-vulnerabilities/verification.md`. If there are no critical/high findings, write "none" and skip the edits
- [X] T017 [US3] Run `npm test`, `npx eslint .` and `npm run build` again after T016; record the bundle size from `du -sk dist` and compare it with T001 (it must be within 10 %, or a justification is written for the PR) in `specs/011-fix-security-vulnerabilities/verification.md`
- [ ] T018 [US3] Do the manual browser verification in `specs/011-fix-security-vulnerabilities/quickstart.md` § 5 (consent flow with PDF under 3 s on the counter device, remote signing, consent guard and combined flow, Ficha de Entrega, deep links and trailing-slash routes, rate limit 429, CRM sync, ARCO+). Record pass/fail per item in `specs/011-fix-security-vulnerabilities/verification.md`

**Checkpoint**: Every vulnerability source is accounted for and nothing in the contract in `contracts/unchanged-interfaces.md` changed.

---

## Phase 6: Polish & Cross-Cutting Concerns

- [X] T019 Confirm `src/lib/legal.js` is unchanged (`git diff --stat main -- src/lib/legal.js` is empty), so `LEGAL_VERSION` stays the same (FR-011)
- [X] T020 Draft the PR description in `specs/011-fix-security-vulnerabilities/verification.md`: alerts closed (by number), packages removed, files deleted, review findings (fixed and listed), bundle-size delta, the code-scanning follow-up if any, and the constitution gates (spec, constitution, legal, browser, build)
- [ ] T021 Before merge, open the PR and confirm (a) every CI job, including dependency review, passes on the first run
  after the final commit (SC-005, FR-009), and (b) the open Dependabot alerts for this branch's dependencies are all
  closed or covered, with no new critical/high alert since T002 (spec Edge Cases); if a new one appeared, fix it in this
  PR. Record both in `specs/011-fix-security-vulnerabilities/verification.md`
- [ ] T022 After merge, check that `gh api 'repos/{owner}/{repo}/dependabot/alerts?state=open' --jq length` returns `0`; check again 7 days later (SC-001) and record both results in `specs/011-fix-security-vulnerabilities/verification.md`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (T001–T002)**: first, on the unchanged code; it records the baseline.
- **Foundational (T003–T005)**: after Setup; blocks US1 because T007 must run on a manifest without `mssql`.
- **US1 (T006–T009)**: after Foundational.
- **US2 (T010–T012)**: after US1. It touches the same lockfile, so T010 follows T007. T012 is a different file and can run any time after T002.
- **US3 (T013–T018)**: the reviews (T014, T015) only read code and can start after Setup. T016–T018 come after US2 so they check the final dependency set.
- **Polish (T019–T022)**: last; T021 needs the PR open; T022 only after merge.

### User Story Dependencies

- US1 and US2 change the same `package-lock.json`, so they run one after the other, not in parallel.
- US3 depends on US1 and US2 only for its final checks (T017, T018).

### Parallel Opportunities

- T002 alongside T001.
- T005 (DEPLOYMENT.md) alongside T003–T004.
- T012 (ci.yml) alongside any dependency task.
- T014 and T015 (read-only reviews) alongside each other and alongside Phases 2–4.

## Parallel Example: User Story 3

```text
Task: "T014 Review server/index.js and server/middleware/*"
Task: "T015 Review server/routes/*.js and server/db/"
```

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Phase 1 baseline, then Phase 2 removal.
2. Phase 3 (US1): the critical and high alerts are gone, and the app builds and passes its tests.
3. Stop and validate: `npm audit --audit-level=high` exits 0.

### Incremental Delivery

1. US1 → no critical/high dependency findings.
2. US2 → audit fully clean; CI exception tidied.
3. US3 → code-level review and full manual verification. This is required before merge: constitution gate 4 (browser verification) applies to every change.

## Notes

- Commit after each phase. Never run `git stash` without a unique tag (shared worktree stash stack).
- Do not touch `src/lib/legal.js`.
- Expected versions come from the 2026-12-15 dry run (research R-01); newer patch releases within the same ranges are fine.

---

## Phase 7: Convergence

- [X] T023 In `DEPLOYMENT.md` § 5.10, delete the bash block (it now only deactivates and reactivates the live revision, with nothing in between) and the paragraph "En el corte real la base es `consent`: antes de copiar…", keeping the closing note that the copy was done and the tool removed, so the section reads as a cut-over record with no runnable step, per FR-012 (partial)

---

## Phase 8: Convergence

- [X] T024 Remove the ops job identity's read access to the old SQL Server database, which only the removed copy tool needed (ponytail review, finding 2): run `DROP USER [azu-umi-consent-ops-np-01];` in that database (an Azure action; needs the user's go-ahead), then update the `db_datareader` grant text in `DEPLOYMENT.md` § 5.7 to say the grant was withdrawn in spec 011, per FR-012 (partial)
