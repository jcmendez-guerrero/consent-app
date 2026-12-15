---

description: "Task list for 009 - PostgreSQL migration and move to Container Apps"
---

# Tasks: Lower-Cost Database (PostgreSQL) and Container Hosting

**Input**: Design documents from `/specs/009-postgresql-container-migration/`, revised 2026-12-10 after the
clarification session (move to Container Apps, new infrastructure in parallel, storage account kept, default address,
rehearsal on the new infrastructure, 7-day acceptance)

**Prerequisites**: plan.md, spec.md, research.md (R-1 … R-16), data-model.md, contracts/ (db-access, data-copy-cli,
runtime-config), quickstart.md

**Tests**: Only what research R-14 requires: pure unit tests (translator, parsers, canonical row), `verify` as the
integrity test, and the manual flows of quickstart.md. No database mocks (constitution Principle II).

**Organization**: Grouped by user story. Done tasks keep their original numbers; tasks added on 2026-12-10 are
numbered from T068. US1 has two phases: the code (done, plus three small additions) and its validation on the new
infrastructure, which needs US3's confirmed decision and US4's resources first.

**Replaced on 2026-12-10**: T033-T039 (separate rehearsal environment and App Service rehearsal deploy) by T076-T084;
T042 and T044-T049 (rehearsal and cutover on App Service, 30-day acceptance) by T085-T092; T052 merged into T050;
T054-T062 (conditional container hosting) by T072-T079 and T092. T041's plan is superseded by T085.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: US1..US4 (user story phases only)
- **OPERATOR**: needs Azure access, a device, or an owner decision; Claude prepares the commands and the record file,
  the operator runs or decides
- Operational records live in `specs/009-postgresql-container-migration/records/`; counts, names and dates only
- Dialect rewrites follow `contracts/db-access.md`; never log or return a database `message`, `detail` or parameter
  value

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Safety net, dependencies and the cost gate that must exist before any new resource (FR-012, FR-013)

- [X] T001 Create the git tag `pre-postgres` on the current `main` tip (`git tag pre-postgres main`) so the SQL Server release and old migrations stay recoverable for rollback; do not push the tag until the owner agrees
- [X] T002 Add the `pg` dependency and move `mssql` from `dependencies` to `devDependencies` in `package.json`; run `npm install` to refresh `package-lock.json`
- [X] T003 [P] Add `migration-reports/` (output of the copy tool) to `.gitignore`
- [X] T004 [P] OPERATOR: record the cost baseline of the last full billing month in `specs/009-postgresql-container-migration/records/cost-baseline.md` per `data-model.md` section 4: cost per resource, serverless min/max vCores, auto-pause delay, paused hours, App Service plan SKU, storage size, current SQL backup retention (needed by T076)
- [ ] T005 OPERATOR: record the cost projection in `specs/009-postgresql-container-migration/records/cost-projection.md`
  for the new setup (PostgreSQL B1ms in Spain Central with its minimum storage and backup, Container Apps with one
  always-on 0.5 vCPU / 1 GiB replica, ACR Basic, Log Analytics at this app's log volume) and, for reference, the
  cheapest viable Azure SQL tier, from the Azure pricing calculator with links (depends on T004)
- [X] T006 OPERATOR: cost gate - the owner approves or rejects the projection in `records/cost-projection.md` (FR-013); if the new setup is not cheaper than today, the owner decides explicitly whether to continue. Do not create paid resources (T075 onwards) before this is recorded

**Checkpoint**: tag exists, dependencies installed, owner decision on cost recorded

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: The database access module, schema and error handling that every route depends on

**CRITICAL**: No route can be ported before T008 and T010-T012 exist

- [X] T007 [P] Write `tests/unit/db-params.test.mjs` first (run with `node --test`; it must fail before T008):
  placeholder translation (`@a`/`@b` become `$1`/`$2` in order of first appearance; a repeated name reuses its `$n`; `@`
  inside single-quoted literals and after `--` is ignored; a placeholder without a matching input throws an `Error` that
  names the placeholder but not the value; an unused input is ignored; an array value is passed as one array parameter)
  and parser configuration (numeric becomes `Number`, date stays the raw `YYYY-MM-DD` string, int8 becomes `Number`)
- [X] T008 Rewrite `server/db/pool.js` per `contracts/db-access.md`: `pg.Pool` (`max` 5, `idleTimeoutMillis` 30000,
  `connectionTimeoutMillis` 10000, TLS with `rejectUnauthorized: true`); password as an async function returning an
  Entra token (`DefaultAzureCredential`, scope `https://ossrdbms-aad.database.windows.net/.default`, `AZURE_CLIENT_ID`
  optional); `PG_AUTH_MODE=password` throws unless `PG_HOST` is `localhost` or `127.0.0.1`; cached pool promise cleared
  on connection failure (no 5-second wake-up retry); `getPool()` and an inert `sql` token object (`NVarChar`,
  `NVarChar(len)`, `VarChar`, `Char(len)`, `Bit`, `Int`, `Date`, `DateTime2`, `Decimal(p,s)`, `MAX`, `Transaction`,
  `Request`); `request().input(name, [type], value).query(text)` returning `{ recordset, rowsAffected: [rowCount] }`;
  `Transaction` with `begin/commit/rollback` bound to one client; type parsers set once at module load (OIDs 1700, 1082,
  20); export the pure translator as a named export for T007; add a `shortcut:` comment that the mssql-style surface can
  go when routes are next touched
- [X] T009 Rewrite `server/db/migrate.js` for `pg`: create `__migrations` (`filename varchar(255)` primary key, `applied_en timestamptz(3) default now()`) if missing, run each unapplied `server/db/migrations/*.sql` in filename order inside one transaction per file, no `GO` splitting, record the filename; keep the same log output and exit codes (depends on T008)
- [X] T010 [P] Create `server/db/migrations/0001_baseline.sql` part 1: `clientes` (unique index on `upper(dni_nie)`),
  `mascotas` (cascade from client, partial index on non-null `microchip`) and `consentimientos` (all CHECK lists,
  `col IS JSON` checks on `clausulas_respuestas`, `condiciones_preexistentes`, `legal_hashes`, `autoriza_fotos_redes`
  default `false`) as the end state of old migrations 0001-0008 in `server/db/migrations/`, using the type mapping of
  `data-model.md` section 1 and no `dbo.` prefix
- [X] T011 Extend `server/db/migrations/0001_baseline.sql` part 2: `visitas`, `tratamientos`, `visita_contactos`, `visita_cargos` (including `importe >= 0` and the partial unique index on `(visita_id) WHERE tipo = 'manipulacion'`) with every CHECK value list and JSON validity check from old migrations 0002-0007 (depends on T010, same file)
- [X] T012 Extend `server/db/migrations/0001_baseline.sql` part 3: `sesiones_firma` (`tipo varchar(20)` with the four allowed values, `estado` list, unique `token_hash`) as the end state of old migration 0008, then delete old `0001_init.sql` to `0008_sesiones_firma_tipo_ancho.sql` from `server/db/migrations/` (they stay under tag `pre-postgres`) (depends on T011)
- [X] T013 [P] Update `server/middleware/errorHandler.js` per `contracts/db-access.md` "Error behaviour": any error carrying a SQLSTATE (`err.code` of five characters) gets a generic Spanish message without database text, and the log line holds only `name`, `code` and the route pattern (`req.route?.path`, never the real path, which can
  carry a signing token); a connection-class error returns HTTP 503 with a non-technical message; non-database errors keep today's behaviour
- [X] T014 [P] Replace the `SQL_*` entries with `PG_HOST`, `PG_DATABASE`, `PG_USER`, `PG_AUTH_MODE`, `PG_PASSWORD` (local only) and optional `AZURE_CLIENT_ID` in `.env.example`, following the table in `contracts/runtime-config.md`
- [X] T015 [P] Update the Exports table of `specs/009-postgresql-container-migration/contracts/db-access.md` to list the named translator export added in T008
- [X] T016 Validate quickstart S1: with a local PostgreSQL 16+ (for example `docker run` on port 5432) and `PG_AUTH_MODE=password` on `localhost`, run `npm run db:migrate` (twice: second run reports everything already applied), `npm test`, `npm run build`, `npm start`; confirm the server starts and the 5-minute cleanup logs no error (depends on T008-T014)

**Checkpoint**: empty PostgreSQL builds from `0001_baseline.sql`, unit tests pass; routes are still on T-SQL and will fail until Phase 3

---

## Phase 3: User Story 1 - Same App, Same Data, Lower Database Bill (Priority: P1) MVP

**Goal**: Every route works on PostgreSQL and every existing record is copied with proof of equality

**Independent Test**: the new PostgreSQL loaded from production by `copy` through the operations job; `verify` exits 0 with zero mismatching ids; all quickstart S4 flows pass on the new address before it is opened to staff

### Port the SQL text (one file each, parallel)

- [X] T017 [P] [US1] Port `server/routes/clientes.js`: client `MERGE ... OUTPUT inserted.id` becomes
  `INSERT ... ON CONFLICT ((upper(dni_nie))) DO UPDATE ... RETURNING id`; every lookup by `dni_nie` compares
  `upper(dni_nie)`; the two `DELETE x FROM ... JOIN` (suppression) become `DELETE ... USING` keeping the order
  (treatments before visits); `TOP 1` becomes `LIMIT 1`; `SYSUTCDATETIME()` becomes `now()`; drop every `dbo.`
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
- [X] T029 [US1] Validate quickstart S2 on the local database through the API or UI: IDs `x1234567a` then `X1234567A`
  give one client; two pets with the same name and different microchips stay distinct; the second handling surcharge is
  rejected; invalid JSON is rejected; prices come back as numbers (`12.5`) and dates as `YYYY-MM-DD`; a provoked
  duplicate shows a generic message and the server log shows no key value

### Data copy and verification tool

- [X] T030 [US1] Create `server/db/tools/copy-from-sqlserver.js` with the `copy` command per
  `contracts/data-copy-cli.md`: env `SRC_SQL_SERVER`, `SRC_SQL_DATABASE`, `PG_*`, `TARGET_HOST_ALLOW` allow-list,
  `REPORT_DIR`; refuse a non-empty target; one PostgreSQL transaction; tables in order `clientes`, `mascotas`,
  `consentimientos`, `visitas`, `tratamientos`, `visita_contactos`, `visita_cargos`, `sesiones_firma`; instants loaded
  as JS `Date`, dates as `YYYY-MM-DD`, `BIT` as boolean, `NULL` kept; print counts only, never row values; exit 0/1.
  Export the pure `canonicalRow(table, row)` function (columns in the order of `data-model.md`, instants
  `YYYY-MM-DDTHH:mm:ss.SSSZ`, dates `YYYY-MM-DD`, numerics fixed-scale, booleans `true`/`false`, `NULL` as `\N`, fields
  joined with `\u001f`) for T031 and T032
- [X] T031 [P] [US1] Write `tests/unit/copy-canonical.test.mjs`: the same logical row from SQL Server types and from PostgreSQL types yields the same canonical string and SHA-256; `NULL` differs from an empty string; deleted together with the tool in T064
- [X] T032 [US1] Add the `verify [--json]` command to `server/db/tools/copy-from-sqlserver.js`: read every table in primary-key order from both sides, compare counts and the per-row SHA-256 set, print `OK` or `MISMATCH` with ids only per table, write the JSON report of `contracts/data-copy-cli.md` to `REPORT_DIR`, exit 0 all match / 2 mismatch / 1 operational error (depends on T030)

### Additions for container hosting (2026-12-10)

- [X] T068 [US1] Create `server/db/migrations/0002_rol_aplicacion.sql` per `contracts/runtime-config.md` "Database
  roles": create the `NOLOGIN` role `consent_app` only if missing (`DO` block over `pg_roles`), `GRANT USAGE ON SCHEMA
  public`, `GRANT SELECT, INSERT, UPDATE, DELETE` on the eight application tables, and `ALTER DEFAULT PRIVILEGES IN
  SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO consent_app`; no environment-specific names
- [X] T069 [P] [US1] Create `server/db/tools/create-app-login.js` (temporary, deleted in T064): read `APP_ROLE`, reject
  it unless it matches `^[A-Za-z0-9._-]{1,63}$`; reuse the connection settings of `server/db/pool.js` (export a small
  config helper there if needed, no second token implementation); in database `postgres` call
  `pgaadauth_create_principal($1, false, false)` unless `pg_roles` already has the role; in `PG_DATABASE` run `GRANT
  consent_app TO` the role as a quoted identifier; print only the role name and the outcome; exit 0/1
- [X] T070 [P] [US1] Move `mssql` from `devDependencies` back to `dependencies` in `package.json` and refresh
  `package-lock.json` (the operations job runs the copy tool from the production image; research R-15); removed again
  in T064
- [X] T071 [US1] Local check on a local PostgreSQL 16+: `npm run db:migrate` twice (`0002` applied, then reported as
  applied); `CREATE ROLE prueba_app LOGIN` by hand (so the script skips `pgaadauth_create_principal`, which exists
  only in Azure), then `create-app-login.js` with `APP_ROLE=prueba_app` twice (grant idempotent); as that role `SELECT` on `clientes`
  works and `CREATE TABLE` fails; `npm test`, `npx eslint server tests`, `npx prettier --check server tests` pass
  (depends on T068-T070)

**Checkpoint**: code ready for the image; nothing in Azure yet


---

## Phase 4: User Story 3 - Hosting Decision Record: Move (Priority: P2)

**Goal**: The owner's decision to move is written with its cost and capability assessment before any new resource

**Independent Test**: `records/hosting-decision.md` states the decision, owner, date, expected monthly cost next to the
baseline, and each FR-020 capability as kept / kept with changes / lost; the owner's confirmation is dated

- [X] T050 [P] [US3] Rewrite `specs/009-postgresql-container-migration/records/hosting-decision.md`: decision "move"
  (owner, 2026-12-10); for each FR-020 capability (idle behaviour, staff sign-in, private database connection, access
  to the existing storage account, identities and secrets, repeatable deployment, logging, periodic cleanup, rate
  limiting, day-to-day operation) whether it is kept as is, kept with changes or lost, from research R-12, R-15 and
  R-16; main risks and effort; empty slots for the figures of T051
- [ ] T051 [US3] OPERATOR: fill the figures in `records/hosting-decision.md` from T004 and T005 (App Service plan SKU
  and monthly cost, current SQL cost, projected monthly cost of the new setup) (depends on T005, T050)
- [ ] T053 [US3] OPERATOR: the owner confirms the decision record in writing with the date (FR-020, SC-007); no new
  resource is created before this (depends on T006, T051)

**Checkpoint**: decision confirmed and cost gate passed

---

## Phase 5: User Story 4 - Container Image and New Infrastructure (Priority: P2)

**Goal**: The app runs on Container Apps in the existing VNet with built-in Entra sign-in, the existing storage account
and the new PostgreSQL; the operations job can run migrations and the copy inside the network

**Independent Test**: quickstart S11 on the new host: 401 without a session, `creado_por` equals the signed-in user,
expired combined session cleared on schedule, one publish and one go-back by image tag

- [X] T072 [P] [US4] Create `Dockerfile` and `.dockerignore` at the repository root per research R-16: build stage
  `node:22-slim` with `npm ci` (its `postinstall` builds the SPA); runtime stage `node:22-slim` with `npm ci
  --omit=dev --ignore-scripts`, copying `server/`, `dist/` and `package*.json`, `USER node`, `EXPOSE 8080`, `CMD
  ["node", "server/index.js"]`; `.dockerignore` excludes `node_modules`, `dist`, `.git`, `.env*`, `migration-reports`,
  `specs` and `.claude`
- [X] T073 [US4] Build check: build the image locally if Docker is available (otherwise the first `az acr build` in
  T077 is the check); run it with `--network container:<local postgres container>` so `PG_HOST=localhost` and
  `PG_AUTH_MODE=password` are accepted; confirm the SPA loads and `/api/clientes` answers (no Easy Auth locally); note
  the image size (depends on T070, T072)
- [X] T074 [US4] Rewrite section 5 of `DEPLOYMENT.md` per `contracts/runtime-config.md` with repeatable `az` commands
  and the chosen resource names (FR-021): two delegated subnets, PostgreSQL server (Entra-only, private access,
  retention from T004), Entra administrators (operator and job identity), Log Analytics, Container Apps environment,
  ACR Basic, job identity and its role assignments, `az acr build`, the operations job and how to run each command
  and read its logs, the container app (identity, variables, secrets, replicas, ingress), built-in authentication with
  the existing app registration and the new redirect URI, publish and go back by image tag, the restore test, and the
  `db_datareader` user for the job identity on the old SQL database (an `mssql` snippet, since `server/db/pool.js` is
  now PostgreSQL only) (depends on T072)
- [X] T075 [US4] OPERATOR: check the storage account's network settings; if it restricts access, add the Container
  Apps subnet to its allowed networks, changing nothing else; record the finding in `records/hosting-decision.md`
  (depends on T053)
- [X] T076 [US4] OPERATOR: create the subnets, PostgreSQL server and database, Log Analytics workspace, Container Apps
  environment, registry and job identity per `DEPLOYMENT.md` section 5 (depends on T053, T074)
- [X] T077 [US4] OPERATOR: build the image with `az acr build`, create the operations job, run it with `npm run
  db:migrate`, then with `create-app-login.js` and `APP_ROLE` = the app identity's name (depends on T071, T073, T076)
- [X] T078 [US4] OPERATOR: create the container app with the existing user-assigned identity (`AcrPull`,
  `AZURE_CLIENT_ID`, `MANAGED_IDENTITY_CLIENT_ID`), the `PG_*` variables, secrets, `minReplicas = maxReplicas = 1` and
  external ingress on 8080; first read the old web app's authentication setting (`az webapp auth show`) and record
  its unauthenticated action and excluded paths in `records/rehearsal-report.md`; configure built-in authentication
  with the existing app registration, the new redirect URI and that same action and paths (depends on T075, T077)
- [X] T079 [US4] OPERATOR: validate quickstart S11 on the new host and record the result in
  `records/rehearsal-report.md` (depends on T078)

**Checkpoint**: new app reachable on its default address with sign-in, empty database, nothing changed on the old
setup

---

## Phase 6: User Story 1 - Validation on the New Infrastructure (Priority: P1)

**Goal**: Prove the copy and every flow on the new setup before it is opened to staff (FR-015)

**Independent Test**: as in Phase 3

- [X] T080 [US1] OPERATOR: create the job identity's read-only user on the old SQL database (`CREATE USER ... FROM
  EXTERNAL PROVIDER`, `db_datareader`) with the `DEPLOYMENT.md` snippet (depends on T076)
- [X] T081 [US1] OPERATOR: quickstart S3 outside store hours: deactivate the new revision, run the job with `copy` and
  then `verify --json`, reactivate; record the times and the per-table result (ids only) in
  `records/rehearsal-report.md` (depends on T079, T080)
- [X] T082 [US1] OPERATOR: quickstart S4 on the new address with a real counter device and tablet, including opening
  a consent signed before the copy and a file uploaded before it; record pass/fail per flow (SC-004) (depends on T081)
- [ ] T083 [P] [US1] OPERATOR: quickstart S5: first response after 8 idle hours under 5 seconds (SC-005) (depends on
  T081)
- [ ] T084 [P] [US1] OPERATOR: quickstart S6: restore the new server to a new server within the last 24 hours, compare
  counts, delete the restored server (SC-008, FR-010) (depends on T081)

**Checkpoint**: data and flows proven on the new setup

---

## Phase 7: User Story 2 - Short, Rehearsed Switch With a Way Back (Priority: P2)

**Goal**: Switch hosting and database together in at most 30 minutes, with the old web app and SQL as the way back

**Independent Test**: the switch and the way back rehearsed on the new infrastructure (S7) within 30 minutes each, the
post-cutover list produced, the new database emptied afterwards


- [X] T040 [P] [US2] Add `verify --since <ISO-8601 instant>` to `server/db/tools/copy-from-sqlserver.js` per `contracts/data-copy-cli.md`: from the target only, list ids and creation times of clients, pets, consents and visits created after the instant, no values (FR-018)
- [X] T041 [P] [US2] Write `specs/009-postgresql-container-migration/records/cutover-plan.md`: window outside opening
  hours, announcement text for staff, steps (announce, stop writes by maintenance response or scale to zero, cancel open
  `esperando`/`conectada`/`firmada` signing sessions by the existing cancel path or one documented statement, final
  `copy`, `verify`, deploy the PostgreSQL build, smoke test of S4, reopen), abort criteria, rollback triggers, rollback
  steps (redeploy tag `pre-postgres` with the old settings, run `verify --since`, re-enter the listed records, decision
  limited to the first store day), acceptance period (default 30 days), who does what
- [X] T085 [P] [US2] Rewrite `specs/009-postgresql-container-migration/records/cutover-plan.md` per research R-9
  (revised): announce; stop the old web app; wait 10 minutes for open signing sessions to expire; deactivate the new
  revision; job `copy` and `verify`; activate; S4 smoke test; re-point every device on the list; reopen and record the
  instant. Abort criteria; rollback (deactivate the new revision, job full `verify` and `verify --since`,
  `az webapp start`, re-point devices, re-apply revocations and suppressions first, then the other listed records,
  first store day only); 7-day acceptance; retirement list (web app, App Service plan, SQL server and
  database, SQL private endpoint and DNS record, anything used only by them); who does what. Replaces the plan of T041
- [ ] T086 [US2] OPERATOR: fill the device list in `records/cutover-plan.md`: every counter workstation and tablet with
  a saved link to the old address (FR-025) (depends on T085)
- [ ] T087 [US2] OPERATOR: quickstart S7 on the new infrastructure: rehearse the switch steps and the way back
  (including a full `verify` and `verify --since` after a few test records and one changed record, and re-pointing
  one device both ways); record times in `records/rehearsal-report.md`; then drop and recreate the new database,
  rerun T077's migrate and login runs, and record the date the rehearsal backups expire
  (depends on T082, T085)
- [ ] T043 [P] [US2] OPERATOR: security review per quickstart S8 and research R-13 in `records/security-review.md`, on
  the new resources: no public database endpoint, Entra-only with the `consent_app` role, no password in any setting,
  TLS, the same unauthenticated behaviour as the old host with 401 on `/api/*`, registry admin user disabled and its
  public endpoint listed as an exception for the owner to accept, provoked constraint violation shows no personal
  data in the response or the logs (SC-010) (depends on T079)
- [ ] T088 [US2] OPERATOR: go/no-go: the owner confirms the cost with the rehearsal figures, the switch date and the
  security review, in writing in `records/cutover-plan.md` (FR-013, FR-016) (depends on T043, T087)
- [X] T089 [US2] OPERATOR: production switch per `records/cutover-plan.md` (quickstart S9); archive the `verify` output;
  note the cutover instant (depends on T086, T088)
- [ ] T090 [US2] OPERATOR: S4 flows on production with test records, then remove them through the privacy-rights flow;
  confirm zero regressions (SC-004) (depends on T089)
- [ ] T091 [US2] OPERATOR: record the acceptance start and end (7 days) in `records/cutover-plan.md`; the old web app
  and SQL stay stopped and untouched; roll back only through the documented procedure (depends on T089)

**Checkpoint**: production on Container Apps and PostgreSQL; old setup stopped as the way back

---

## Phase 8: Retirement and Polish

**Purpose**: Delete the old setup, remove temporary tooling, final documentation and checks

- [ ] T092 [US4] OPERATOR: after 7 days and the owner's approval, delete the old resources one by one from the
  retirement list in `records/cutover-plan.md`, never the resource group; remove the old redirect URI from the app
  registration; delete the operations job and the job identity (and its PostgreSQL administrator entry); keep the
  user-assigned Blob identity, the VNet and shared DNS zones, the storage account and the resource group; the App
  Service integration subnet and the SQL private DNS zone only with the network owner's agreement; check that
  the storage account and the new resources are intact; record names, date and who in `records/retirement.md`
  (FR-019, SC-009) (depends on T091)
- [ ] T063 [P] Rewrite `DEPLOYMENT.md`, `README.md` and `.env.example` so they describe only Container Apps and
  PostgreSQL: no App Service, SQL Server, `mssql`, SQL private endpoint or `SQL_*` variable remains (FR-027) (after
  T092)
- [ ] T064 After T092: delete `server/db/tools/copy-from-sqlserver.js`, `server/db/tools/canonical.js`,
  `server/db/tools/create-app-login.js`, `tests/unit/copy-canonical.test.mjs`, the `mssql` dependency in
  `package.json` (refresh the lock file) and the `migration-reports/` lines of `.gitignore` and `.dockerignore`;
  confirm nothing on `main` still references SQL Server

- [X] T065 [P] FR-029 checks: `npm audit` shows no blocking vulnerability introduced by `pg`; `git diff main -- src/lib/legal.js` is empty (no legal text or `LEGAL_VERSION` change)
- [ ] T066 OPERATOR: after one full billing period on the new setup, record the actual cost and the comparison with
  the baseline in `records/cost-baseline.md` (FR-014, SC-001)
- [ ] T067 Run quickstart S12 and the final constitution check against `plan.md`; run `npm test` and `npm run build`;
  tick every task of this file

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1**: T004 → T005 → T006 (cost gate). No paid resource before T006 and T053
- **Phase 2 and Phase 3 code**: done; additions T068-T071 need nothing from Azure
- **Phase 4 (US3)**: T050 any time; T051 after T005; T053 after T006 and T051
- **Phase 5 (US4)**: T072-T074 any time; T075-T079 after T053
- **Phase 6 (US1 validation)**: after T079
- **Phase 7 (US2)**: T085 any time; T087 after T082; production switch T089 after T088
- **Phase 8**: after the 7-day acceptance (T091)

### Parallel Opportunities

- Now, without Azure: T050, T068, T069, T070, T072, T074 and T085 touch different files
- With the operator: T004 while the code additions are written; T083 and T084 after T081; T043 alongside T087

---

## Parallel Example: work that needs no Azure access

```text
Task: "T068 Create server/db/migrations/0002_rol_aplicacion.sql"
Task: "T069 Create server/db/tools/create-app-login.js"
Task: "T072 Create Dockerfile and .dockerignore"
Task: "T085 Rewrite records/cutover-plan.md"
```

---

## Implementation Strategy

### Next steps

1. Claude: T068-T074 (except operator steps), T050, T085 — all local, no cost
2. Operator: T004-T006 and T051, T053 (cost gate and decision record)
3. Operator with prepared commands: T075-T084 (build, prove)
4. Rehearsal, security review, go/no-go, switch, acceptance (T085-T091)
5. Retirement and cleanup (T092, T063, T064, T066, T067)

### Notes

- Every OPERATOR task writes its outcome into `records/`; those files hold counts, names and dates only, never
  personal data
- Commit after each task or logical group; do not push the `pre-postgres` tag without the owner's agreement
- Never weaken a rule (case-insensitive client identity, single handling surcharge, JSON validity, consent guard) to
  make a port pass
- Never change the old web app, the SQL database or the storage account before retirement, except T075 (adding the new
  subnet to the storage account's allowed networks if needed) and stopping the old web app at the switch

---

## Phase 9: Convergence

- [X] T093 CRITICAL: remove the unused `VarChar` entry from the `sql` type shim in `server/db/pool.js` (no route
  calls `sql.VarChar`) per Constitution I (contradicts)
- [X] T094 Update the comments of `.env.example` for the move: say that in Azure the container app and the operations
  job set `PG_HOST`, `PG_DATABASE`, `PG_USER` and `AZURE_CLIENT_ID` (required there, the user-assigned identity's
  client id) and that the App Service text applies only until retirement, per plan: `.env.example` touch-point and
  `contracts/runtime-config.md` (partial)

---

## Phase 10: Infrastructure as built (2026-12-13)

The owner chose North Europe and existing resources: VNet `azu-vnet-np-02`, the shared PostgreSQL server
`azu-psql-flex-neu-np-01`, the new storage account `azusaconsentnpneu01`, the shared registry `azuacrsharedmaxnp01` and
the Key Vault. T075 and T076 were done this way (`DEPLOYMENT.md` 5.2-5.4); T077 no longer
runs `create-app-login.js` and the rehearsal uses the database `consent_ensayo`.

- [X] T095 Read the storage account name from `BLOB_ACCOUNT_NAME` in `server/lib/blobClient.js` (the account changes
  to `azusaconsentnpneu01`) and document it in `.env.example`, `contracts/runtime-config.md` and `DEPLOYMENT.md` 5.8
- [X] T096 Remove `server/db/tools/create-app-login.js` and the `configuracion` export in `server/db/pool.js`: on the
  shared server the operator, as Entra administrator, creates both logins and `consent_app` (`DEPLOYMENT.md` 5.3)
- [X] T097 [US4] Copy the consent PDFs from `azusaappconsentnp01` to `azusaconsentnpneu01` (container
  `consentimientos`, same blob paths) from inside the VNet with the job identity (`Storage Blob Data Reader` on the old
  account, `Storage Blob Data Contributor` on the new one), then compare names and sizes; part of the rehearsal and of
  the cutover window, before devices are re-pointed
- [X] T098 [US4] OPERATOR: the owner accepts or rejects the shared server's exceptions in `records/security-review.md`
  (public access with the allow-all-Azure rule, password authentication enabled, shared registry's public endpoint)
- [X] T099 Create the app identity `azu-umi-consent-app-neu-np-01` in North Europe (`azu-umi-consent-kv-np-01` has
  regional isolation in Spain Central and cannot be assigned there), with `AcrPull`, `Storage Blob Data Contributor`
  on the new account, `Key Vault Secrets User` on the SIWEB360 secret only, and a PostgreSQL login in `consent_app`;
  give the `public` schema of both databases to the job identity (Azure creates it owned by `azure_pg_admin`)
- [ ] T100 OPERATOR: the old web app's sign-in secret ("Generated by App Service") expires on 2026-12-31; renew it
  if the old web app must keep working through the rehearsal and the 7-day acceptance
- Notes 2026-12-13: the owner approved T004 and T006 without the baseline and projection figures being recorded
  (`records/hosting-decision.md`, "Aprobación del coste"); T005 stays open. T097 needed no copy: the old account's
  only container held 0 blobs (BlobCount metric). T098: the owner accepts using the shared server and its exceptions.
- Notes 2026-12-13 (cutover): the owner reported every flow working on the new address (T082) and decided to switch
  the same day; T087 and T088 were skipped. Production switch done at 12:46 UTC (`records/cutover-plan.md`); the
  acceptance (T091) runs until 2026-12-20 12:46 UTC, with the old web app stopped and the old SQL untouched.

