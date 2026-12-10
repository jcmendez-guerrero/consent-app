---

description: "Task list for 009 - PostgreSQL migration and hosting evaluation"
---

# Tasks: Lower-Cost Database (PostgreSQL) and Hosting Evaluation

**Input**: Design documents from `/specs/009-postgresql-container-migration/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/ (db-access, data-copy-cli, runtime-config), quickstart.md

**Tests**: Only what research R-14 requires: a pure unit test of the placeholder translator and type parsers, a pure unit test of the copy tool's canonical row string, the copy tool's `verify` as the integrity test, and the manual flows of quickstart.md. No database mocks (constitution Principle II).

**Organization**: Grouped by user story. US1 (P1) is the MVP. US3 (hosting decision) only needs documents and can run in parallel with everything from the start. US4 starts only after US2's acceptance period begins (plan: one infrastructure change at a time).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: US1..US4 (user story phases only)
- **OPERATOR**: needs Azure access, a device, or an owner decision; Claude prepares the commands and the record file, the operator runs or decides
- Operational records live in `specs/009-postgresql-container-migration/records/` (created by the first task that writes there)
- Dialect rewrites follow the table in `contracts/db-access.md`; after any rewrite, never log or return a database `message`, `detail` or parameter value

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Safety net, dependencies and the cost baseline that must exist before any change (FR-012, FR-013)

- [X] T001 Create the git tag `pre-postgres` on the current `main` tip (`git tag pre-postgres main`) so the SQL Server release and old migrations stay recoverable for rollback; do not push the tag until the owner agrees
- [X] T002 Add the `pg` dependency and move `mssql` from `dependencies` to `devDependencies` in `package.json`; run `npm install` to refresh `package-lock.json`
- [X] T003 [P] Add `migration-reports/` (output of the copy tool) to `.gitignore`
- [ ] T004 [P] OPERATOR: record the cost baseline of the last full billing month in `specs/009-postgresql-container-migration/records/cost-baseline.md` per `data-model.md` section 4: cost per resource, serverless min/max vCores, auto-pause delay, paused hours, App Service plan SKU, storage size, current SQL backup retention (needed by T033)
- [ ] T005 OPERATOR: record the cost projection in `specs/009-postgresql-container-migration/records/cost-projection.md` for PostgreSQL B1ms (Spain Central, confirm availability and minimum storage), the cheapest viable Azure SQL tier, App Service and Container Apps with registry, from the Azure pricing calculator with links (depends on T004)
- [ ] T006 OPERATOR: cost gate - the owner approves or rejects the projection in `records/cost-projection.md` (FR-013); if PostgreSQL is not cheaper than today or than the cheapest Azure SQL tier, the owner decides explicitly whether to continue. Do not provision paid resources (T033 onwards) before this is recorded

**Checkpoint**: tag exists, dependencies installed, owner decision on cost recorded

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: The database access module, schema and error handling that every route depends on

**CRITICAL**: No route can be ported before T008 and T010-T012 exist

- [X] T007 [P] Write `tests/unit/db-params.test.mjs` first (run with `node --test`; it must fail before T008): placeholder translation (`@a`/`@b` become `$1`/`$2` in order of first appearance; a repeated name reuses its `$n`; `@` inside single-quoted literals and after `--` is ignored; a placeholder without a matching input throws an `Error` that names the placeholder but not the value; an unused input is ignored; an array value is passed as one array parameter) and parser configuration (numeric becomes `Number`, date stays the raw `YYYY-MM-DD` string, int8 becomes `Number`)
- [X] T008 Rewrite `server/db/pool.js` per `contracts/db-access.md`: `pg.Pool` (`max` 5, `idleTimeoutMillis` 30000, `connectionTimeoutMillis` 10000, TLS with `rejectUnauthorized: true`); password as an async function returning an Entra token (`DefaultAzureCredential`, scope `https://ossrdbms-aad.database.windows.net/.default`, `AZURE_CLIENT_ID` optional); `PG_AUTH_MODE=password` throws unless `PG_HOST` is `localhost` or `127.0.0.1`; cached pool promise cleared on connection failure (no 5-second wake-up retry); `getPool()` and an inert `sql` token object (`NVarChar`, `NVarChar(len)`, `VarChar`, `Char(len)`, `Bit`, `Int`, `Date`, `DateTime2`, `Decimal(p,s)`, `MAX`, `Transaction`, `Request`); `request().input(name, [type], value).query(text)` returning `{ recordset, rowsAffected: [rowCount] }`; `Transaction` with `begin/commit/rollback` bound to one client; type parsers set once at module load (OIDs 1700, 1082, 20); export the pure translator as a named export for T007; add a `shortcut:` comment that the mssql-style surface can go when routes are next touched
- [X] T009 Rewrite `server/db/migrate.js` for `pg`: create `__migrations` (`filename varchar(255)` primary key, `applied_en timestamptz(3) default now()`) if missing, run each unapplied `server/db/migrations/*.sql` in filename order inside one transaction per file, no `GO` splitting, record the filename; keep the same log output and exit codes (depends on T008)
- [X] T010 [P] Create `server/db/migrations/0001_baseline.sql` part 1: `clientes` (unique index on `upper(dni_nie)`), `mascotas` (cascade from client, partial index on non-null `microchip`) and `consentimientos` (all CHECK lists, `col IS JSON` checks on `clausulas_respuestas`, `condiciones_preexistentes`, `legal_hashes`, `autoriza_fotos_redes` default `false`) as the end state of old migrations 0001-0008 in `server/db/migrations/`, using the type mapping of `data-model.md` section 1 and no `dbo.` prefix
- [X] T011 Extend `server/db/migrations/0001_baseline.sql` part 2: `visitas`, `tratamientos`, `visita_contactos`, `visita_cargos` (including `importe >= 0` and the partial unique index on `(visita_id) WHERE tipo = 'manipulacion'`) with every CHECK value list and JSON validity check from old migrations 0002-0007 (depends on T010, same file)
- [X] T012 Extend `server/db/migrations/0001_baseline.sql` part 3: `sesiones_firma` (`tipo varchar(20)` with the four allowed values, `estado` list, unique `token_hash`) as the end state of old migration 0008, then delete old `0001_init.sql` to `0008_sesiones_firma_tipo_ancho.sql` from `server/db/migrations/` (they stay under tag `pre-postgres`) (depends on T011)
- [X] T013 [P] Update `server/middleware/errorHandler.js` per `contracts/db-access.md` "Error behaviour": any error carrying a SQLSTATE (`err.code` of five characters) gets a generic Spanish message without database text, and the log line holds only `name`, `code` and `req.path`; a connection-class error returns HTTP 503 with a non-technical message; non-database errors keep today's behaviour
- [X] T014 [P] Replace the `SQL_*` entries with `PG_HOST`, `PG_DATABASE`, `PG_USER`, `PG_AUTH_MODE`, `PG_PASSWORD` (local only) and optional `AZURE_CLIENT_ID` in `.env.example`, following the table in `contracts/runtime-config.md`
- [X] T015 [P] Update the Exports table of `specs/009-postgresql-container-migration/contracts/db-access.md` to list the named translator export added in T008
- [X] T016 Validate quickstart S1: with a local PostgreSQL 16+ (for example `docker run` on port 5432) and `PG_AUTH_MODE=password` on `localhost`, run `npm run db:migrate` (twice: second run reports everything already applied), `npm test`, `npm run build`, `npm start`; confirm the server starts and the 5-minute cleanup logs no error (depends on T008-T014)

**Checkpoint**: empty PostgreSQL builds from `0001_baseline.sql`, unit tests pass; routes are still on T-SQL and will fail until Phase 3

---

## Phase 3: User Story 1 - Same App, Same Data, Lower Database Bill (Priority: P1) MVP

**Goal**: Every route works on PostgreSQL and every existing record is copied with proof of equality

**Independent Test**: Rehearsal PostgreSQL loaded from a copy of production by `copy`; `verify` exits 0 with zero mismatching ids; all quickstart S4 flows pass on a rehearsal deployment

### Port the SQL text (one file each, parallel)

- [X] T017 [P] [US1] Port `server/routes/clientes.js`: client `MERGE ... OUTPUT inserted.id` becomes `INSERT ... ON CONFLICT ((upper(dni_nie))) DO UPDATE ... RETURNING id`; every lookup by `dni_nie` compares `upper(dni_nie)`; the two `DELETE x FROM ... JOIN` (suppression) become `DELETE ... USING` keeping the order (treatments before visits); `TOP 1` becomes `LIMIT 1`; `SYSUTCDATETIME()` becomes `now()`; drop every `dbo.`
- [X] T018 [P] [US1] Port `server/routes/mascotas.js`: pet `MERGE ... OUTPUT` becomes the single-statement data-modifying CTE of `contracts/db-access.md` (`UPDATE ... RETURNING id`, then `INSERT ... WHERE NOT EXISTS (SELECT 1 FROM upd) RETURNING id`, then `UNION ALL`); name and microchip comparisons use `lower()` on both sides; `SYSUTCDATETIME()` to `now()`; drop `dbo.`
- [X] T019 [P] [US1] Port `server/routes/consentimientos.js`: `TOP 1` to `LIMIT 1`, `SYSUTCDATETIME()` to `now()`, drop `dbo.`; confirm consent evidence columns (signature, `legal_hashes`, fingerprint, version) are written and read unchanged as `text`
- [X] T020 [P] [US1] Port `server/routes/visitas.js`: 5 `SYSUTCDATETIME()`, 1 `TOP 1`, `dbo.` removal; keep the transaction code as is; verify the single-handling-surcharge rule now relies on the partial unique index and that its violation is still reported to the user as today (map SQLSTATE `23505` where the old code relied on SQL Server error numbers)
- [X] T021 [P] [US1] Port `server/routes/tratamientos.js`: drop `dbo.` and any T-SQL left in its SQL strings
- [X] T022 [P] [US1] Port `server/routes/firma.js`: 11 `SYSUTCDATETIME()` to `now()`, 2 `DATEADD(...)` to `now() - interval '...'` / `now() + interval '...'`, drop `dbo.`; keep expiry and cancel semantics (cancel nulls `payload` and `resultado`)
- [X] T023 [P] [US1] Port `server/routes/registrosCombinados.js`: 2 `MERGE ... OUTPUT` (client with the clients pattern of T017, pet with the CTE of T018), 2 `TOP 1`, 5 `SYSUTCDATETIME()`, drop `dbo.`; keep the `sql.Transaction`/`sql.Request` flow; replace the diagnostic that logs `err?.number` near line 520 with `name` and SQLSTATE `code` only; keep `limpiarSesionesCombinadas` working for T026
- [X] T024 [P] [US1] Port `server/routes/siweb360.js` and `server/lib/siweb360.js`: drop `dbo.` and any T-SQL left (5 occurrences in total)
- [X] T025 [P] [US1] Port `server/lib/registros.js` (`dbo.`, `sql.Request` usage stays) and `server/lib/visitasDetalle.js`: `IN (SELECT value FROM OPENJSON(@ids))` becomes `visita_id = ANY(@ids)` and the caller passes a JS array instead of `JSON.stringify(ids)`; keep the table/ordering whitelist that builds the query text
- [X] T026 [US1] Update `server/index.js`: the cleanup query and its comments (no SQL Server wording, no "wake-up" wording), cleanup timer kept at 5 minutes, errors logged as `name` and `code` only (depends on T023)
- [X] T027 [P] [US1] Review `server/lib/mappers.js` and the signature/visit mappers for assumptions about `mssql` types: `date` columns arrive as `YYYY-MM-DD` strings, `timestamptz` as `Date` (`toISOString()`), numerics as `Number`, JSON columns as `text` for `parseJsonColumn`; fix only what breaks
- [X] T028 [US1] Static completeness check: `grep -rnE "dbo\.|SYSUTCDATETIME|OPENJSON|DATEADD|TOP [0-9(]|OUTPUT inserted|MERGE|HOLDLOCK|ISJSON|from \"mssql\"" server` returns nothing outside `server/db/tools/`; `npm test` and `npm run build` pass (depends on T017-T027)
- [X] T029 [US1] Validate quickstart S2 on the local database through the API or UI: IDs `x1234567a` then `X1234567A` give one client; two pets with the same name and different microchips stay distinct; the second handling surcharge is rejected; invalid JSON is rejected; prices come back as numbers (`12.5`) and dates as `YYYY-MM-DD`; a provoked duplicate shows a generic message and the server log shows no key value

### Data copy and verification tool

- [X] T030 [US1] Create `server/db/tools/copy-from-sqlserver.js` with the `copy` command per `contracts/data-copy-cli.md`: env `SRC_SQL_SERVER`, `SRC_SQL_DATABASE`, `PG_*`, `TARGET_HOST_ALLOW` allow-list, `REPORT_DIR`; refuse a non-empty target; one PostgreSQL transaction; tables in order `clientes`, `mascotas`, `consentimientos`, `visitas`, `tratamientos`, `visita_contactos`, `visita_cargos`, `sesiones_firma`; instants loaded as JS `Date`, dates as `YYYY-MM-DD`, `BIT` as boolean, `NULL` kept; print counts only, never row values; exit 0/1. Export the pure `canonicalRow(table, row)` function (columns in the order of `data-model.md`, instants `YYYY-MM-DDTHH:mm:ss.SSSZ`, dates `YYYY-MM-DD`, numerics fixed-scale, booleans `true`/`false`, `NULL` as `\N`, fields joined with `\u001f`) for T031 and T032
- [X] T031 [P] [US1] Write `tests/unit/copy-canonical.test.mjs`: the same logical row from SQL Server types and from PostgreSQL types yields the same canonical string and SHA-256; `NULL` differs from an empty string; deleted together with the tool in T064
- [X] T032 [US1] Add the `verify [--json]` command to `server/db/tools/copy-from-sqlserver.js`: read every table in primary-key order from both sides, compare counts and the per-row SHA-256 set, print `OK` or `MISMATCH` with ids only per table, write the JSON report of `contracts/data-copy-cli.md` to `REPORT_DIR`, exit 0 all match / 2 mismatch / 1 operational error (depends on T030)

### Rehearsal environment and validation (OPERATOR, after T006)

- [ ] T033 [US1] OPERATOR: provision the rehearsal PostgreSQL Flexible Server per `contracts/runtime-config.md` (Burstable B1ms, version 16+, Spain Central, Entra-only, private access in a delegated subnet with private DNS, public access disabled, TLS required, backup retention at least the value recorded in T004 and not below 7 days); write the repeatable `az` commands in a new "PostgreSQL" section of `DEPLOYMENT.md` and record resource names in `records/rehearsal-report.md`; if the subnet cannot be approved, use the documented fallback of research R-11 as a recorded time-boxed exception
- [ ] T034 [US1] OPERATOR: create the Entra administrator, create the application role from the app's Managed Identity (`pgaadauth_create_principal`) limited to `SELECT, INSERT, UPDATE, DELETE` on the application tables, and run `npm run db:migrate` under the administrator identity; document the exact statements in the `DEPLOYMENT.md` PostgreSQL section (depends on T033)
- [ ] T035 [US1] OPERATOR: deploy a rehearsal copy of the app (same zip-deploy procedure as `DEPLOYMENT.md`, same Easy Auth, `PG_*` settings, no database password in any setting) pointing at the rehearsal database (depends on T028, T034)
- [ ] T036 [US1] OPERATOR: validate quickstart S3: load a recent copy of the SQL database, run `copy` then `verify --json`, time both steps, record counts and the report path in `records/rehearsal-report.md`; expected `verify` exit 0 with zero mismatching ids (SC-002) (depends on T032, T034)
- [ ] T037 [US1] OPERATOR: validate quickstart S4 on the rehearsal app with a real counter device and tablet: all eight flows, including opening an old consent and comparing signature, date, legal version and fingerprint; confirm page loads under 2 s and no error shows personal data; record results (depends on T035, T036)
- [ ] T038 [US1] OPERATOR: validate quickstart S5: leave rehearsal app and database idle at least 8 hours, open the app, record the first-response time (expected under 5 s, SC-005)
- [ ] T039 [US1] OPERATOR: validate quickstart S6: restore the rehearsal server to a new server at a point in the last 24 hours, compare counts, record the result (SC-008, FR-010)

**Checkpoint**: US1 complete - the app runs on PostgreSQL with verified data; production is still on SQL Server

---

## Phase 4: User Story 2 - Short, Rehearsed Switch With a Way Back (Priority: P2)

**Goal**: Move production in a window of at most 30 minutes with a rehearsed rollback

**Independent Test**: Run the full procedure twice on the rehearsal environment (accept path and go-back path); measured unavailability at most 30 minutes, no record lost, post-cutover list produced

- [X] T040 [P] [US2] Add `verify --since <ISO-8601 instant>` to `server/db/tools/copy-from-sqlserver.js` per `contracts/data-copy-cli.md`: from the target only, list ids and creation times of clients, pets, consents and visits created after the instant, no values (FR-018)
- [X] T041 [P] [US2] Write `specs/009-postgresql-container-migration/records/cutover-plan.md`: window outside opening hours, announcement text for staff, steps (announce, stop writes by maintenance response or scale to zero, cancel open `esperando`/`conectada`/`firmada` signing sessions by the existing cancel path or one documented statement, final `copy`, `verify`, deploy the PostgreSQL build, smoke test of S4, reopen), abort criteria, rollback triggers, rollback steps (redeploy tag `pre-postgres` with the old settings, run `verify --since`, re-enter the listed records, decision limited to the first store day), acceptance period (default 30 days), who does what
- [ ] T042 [US2] OPERATOR: rehearse the cutover and then the rollback on the rehearsal environment per `records/cutover-plan.md` (quickstart S7); record unavailable time, rollback time (under 30 minutes), problems found and fixes in `records/rehearsal-report.md`; repeat until both are within limits (depends on T037, T040, T041)
- [ ] T043 [P] [US2] OPERATOR: security review per quickstart S8 and research R-13, written to `records/security-review.md`: no public database endpoint, Entra-only with least-privilege role, no password in any setting, TLS, provoked constraint violation shows no personal data in the response or the logs (SC-010), unauthenticated requests still rejected
- [ ] T044 [US2] OPERATOR: provision the production PostgreSQL server and application role by repeating T033-T034 with production names from the `DEPLOYMENT.md` PostgreSQL section; record names in `records/cutover-plan.md` (depends on T006, T042)
- [ ] T045 [US2] OPERATOR: go/no-go - the owner confirms the cost projection with the rehearsal figures, approves the switch date and the security review, in writing in `records/cutover-plan.md` (FR-013, FR-016) (depends on T042, T043, T044)
- [ ] T046 [US2] OPERATOR: execute the production cutover per `records/cutover-plan.md` (quickstart S9); archive the `verify` report; note the cutover instant (depends on T045)
- [ ] T047 [US2] OPERATOR: run the S4 flows on production with test records, then remove them through the privacy-rights flow; confirm zero regressions (SC-004) and record in `records/cutover-plan.md` (depends on T046)
- [ ] T048 [US2] OPERATOR: record the acceptance start date and end date in `records/cutover-plan.md`; during the period only roll back through the documented procedure (depends on T047)
- [ ] T049 [US2] OPERATOR: after the owner approves at the end of the acceptance period, delete the SQL database and its private endpoint within 7 days, and record names and date in `specs/009-postgresql-container-migration/records/retirement.md` (FR-019, SC-009) (depends on T048)

**Checkpoint**: Production runs on PostgreSQL; the old database is retired

---

## Phase 5: User Story 3 - Hosting Decision (Priority: P2)

**Goal**: A written, numbers-based recommendation the owner approves or rejects (parallel with all other phases)

**Independent Test**: The record covers every criterion of FR-020, ends in one recommendation, and carries the owner's decision

- [ ] T050 [P] [US3] Write the facts section of `specs/009-postgresql-container-migration/records/hosting-decision.md`: current App Service plan SKU and monthly cost, real request volume and idle pattern, tablets and bookmarks that depend on the current address (from T004 and the Azure portal)
- [ ] T051 [P] [US3] OPERATOR: add Container Apps figures to `records/hosting-decision.md` from the calculator: consumption cost at `minReplicas: 1` for this app's CPU and memory, free grant, registry cost, with calculator links; and note the unverified items of research R-12 (identity header names under built-in authentication)
- [ ] T052 [US3] Complete `records/hosting-decision.md` (depends on T050, T051): compare the options on every FR-020 criterion (monthly cost, idle behaviour, staff sign-in, private DB connection, identities and secrets, repeatable deployment, logging and diagnostics, cleanup timer and rate limiting, effort and risk of moving, operating effort), state for each capability of US3 scenario 2 whether it is kept, kept with changes or lost, end in one recommendation with rationale, main risks and effort
- [ ] T053 [US3] OPERATOR: the owner approves or rejects the recommendation in writing with the date in `records/hosting-decision.md` (FR-021, SC-007); if "stay", record that hosting is unchanged (FR-022), mark Phase 6 as not applicable and skip it

**Checkpoint**: Decision recorded; Phase 6 runs only on "move"

---

## Phase 6: User Story 4 - Container Hosting, only if T053 says "move" (Priority: P3)

**Goal**: Same behaviour for staff and tablets on Container Apps with a repeatable publish procedure

**Independent Test**: Quickstart S11 on a non-production environment, then one trivial update published and rolled back with the documented procedure

**Do not start before T048 (acceptance period started) and a "move" decision in T053**

- [ ] T054 [P] [US4] Create `Dockerfile` (`node:22-slim`, `npm ci`, `npm run build`, start `node server/index.js`, port 8080, production dependencies only) and `.dockerignore` at the repository root
- [ ] T055 [US4] Build and run the image locally against a local PostgreSQL (`PG_AUTH_MODE=password`), check the SPA loads and `/api/*` answers with auth disabled locally as in development (depends on T054)
- [ ] T056 [US4] OPERATOR: create the non-production registry and the Container Apps environment inside the existing VNet, with `minReplicas = maxReplicas = 1`, system-assigned identity for the database role, the user-assigned identity re-attached for Blob, the variables of `contracts/runtime-config.md`; record in `records/hosting-cutover.md` (depends on T055)
- [ ] T057 [US4] OPERATOR: configure built-in Entra authentication and the new redirect URI on the app registration; verify unauthenticated `/` and `/api/clientes` are rejected and that `creado_por` equals the signed-in name (confirms the header names flagged in research R-12) (depends on T056)
- [ ] T058 [US4] OPERATOR: validate quickstart S11: an expired combined signing session is removed on schedule, one trivial update is published with the documented procedure and the previous revision is restored (depends on T057)
- [ ] T059 [US4] Document the publish and revision-rollback procedure in `DEPLOYMENT.md` (build image, push, update revision, switch back) (depends on T058)
- [ ] T060 [US4] OPERATOR: plan address continuity in `records/hosting-cutover.md`: redirect from the old host for a stated period, Entra redirect URI, tablet bookmarks and QR links already shown (FR-025); owner approves
- [ ] T061 [US4] OPERATOR: production move per `records/hosting-cutover.md`; keep the old App Service stopped (not deleted) for the acceptance period
- [ ] T062 [US4] OPERATOR: after acceptance, delete the old App Service and plan and record it in `records/retirement.md`

**Checkpoint**: Container hosting accepted and old hosting retired

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Documentation, cleanup of temporary tooling, final checks

- [ ] T063 [P] Rewrite `DEPLOYMENT.md`, `README.md` and `.env.example` so they describe only PostgreSQL (and the final hosting): no SQL Server, `mssql`, private endpoint for SQL or `SQL_*` variable remains (FR-027) (after T049)
- [ ] T064 After T049: delete `server/db/tools/copy-from-sqlserver.js`, `tests/unit/copy-canonical.test.mjs`, the `mssql` devDependency in `package.json` (refresh the lock file) and the `migration-reports/` line of `.gitignore`; confirm nothing on `main` still references SQL Server
- [X] T065 [P] FR-029 checks: `npm audit` shows no blocking vulnerability introduced by `pg`; `git diff main -- src/lib/legal.js` is empty (no legal text or `LEGAL_VERSION` change)
- [ ] T066 OPERATOR: after one full billing period on the new setup, record the actual cost and the comparison with the baseline in `records/cost-baseline.md` (FR-014, SC-001)
- [ ] T067 Run quickstart S12 and the final constitution check against `plan.md`; run `npm test` and `npm run build`; tick every task of this file

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: starts immediately; T006 blocks every paid resource (T033, T044)
- **Foundational (Phase 2)**: depends on T001-T002; blocks all route porting
- **US1 (Phase 3)**: depends on Phase 2; code tasks T017-T027 are parallel, rehearsal tasks need T006
- **US2 (Phase 4)**: depends on US1 (T037) for the rehearsal; T040 and T041 can start once T032 exists
- **US3 (Phase 5)**: independent; can start right after T004
- **US4 (Phase 6)**: only after T053 says "move" and T048 is done
- **Polish (Phase 7)**: T063-T064 after T049 (and after Phase 6 if it ran); T065 any time after Phase 3

### Within US1

- T007 (test) before T008; T008 before T009 and all route ports
- T010 to T012 sequential (same file), parallel with T008
- T017-T027 touch different files and can run together; T028 closes them
- T030 before T031 and T032

### Parallel Opportunities

- T003, T004 together at the start; T007, T010, T013, T014, T015 together after T002
- T017-T025 and T027 together after T008 and T012
- T043, T040, T041 together during the rehearsal
- All of Phase 5 alongside Phases 2-4

---

## Parallel Example: User Story 1 (code port)

```text
Task: "Port server/routes/clientes.js"
Task: "Port server/routes/mascotas.js"
Task: "Port server/routes/consentimientos.js"
Task: "Port server/routes/visitas.js"
Task: "Port server/routes/firma.js"
Task: "Port server/routes/registrosCombinados.js"
```

---

## Implementation Strategy

### MVP First (User Story 1 only)

1. Phase 1 and Phase 2 (cost gate T006 approved, local build green in T016)
2. Phase 3 code port and tool (T017-T032), local checks (T028, T029)
3. Rehearsal (T033-T039): STOP and VALIDATE - `verify` clean and all S4 flows pass
4. Production is still untouched at this point

### Incremental Delivery

1. US1 proves the data and the code on a rehearsal copy
2. US2 moves production with a rehearsed way back, then retires the old database after the acceptance period
3. US3 delivers the hosting decision at any time; US4 only if the owner says "move"

### Notes

- Every OPERATOR task writes its outcome into `specs/009-postgresql-container-migration/records/`; those files hold counts, names and dates only, never personal data
- Commit after each task or logical group; do not push the `pre-postgres` tag without the owner's agreement
- Never weaken a rule (case-insensitive client identity, single handling surcharge, JSON validity, consent guard) to make a port pass
