# Research: PostgreSQL Migration and Move to Container Hosting

**Feature**: 009-postgresql-container-migration | **Date**: 2026-11-24, revised 2026-12-10 (owner's decision to move hosting)

All "NEEDS CLARIFICATION" items from the Technical Context are resolved below. Prices were taken from web searches on 2026-11-24 and are **list-price indications, not quotes**: several official pages did not render values, and some figures come from third-party aggregators. Every cost number must be re-checked in the Azure pricing calculator during the baseline task (FR-012/FR-013).

## Current state (measured from the repository)

- **Database**: Azure SQL Database, General Purpose **serverless** (`GP_S_Gen5`, per the comment in `server/db/pool.js`), reached with `mssql` through Managed Identity, over a Private Endpoint (public access still on).
- **Hosting**: Azure App Service (Linux, Node 22, Spain Central), Easy Auth (Entra ID), VNet integration, zip deploy by hand (no CI/CD).
- **Coupling to SQL Server**: 12 server files use the database; 272 `.input(...)` parameter calls; 14 `sql.Transaction`/`sql.Request` uses; ~111 T-SQL-specific constructs (`SYSUTCDATETIME`, `DATEADD`, `TOP 1`, `MERGE ... OUTPUT inserted`, `OPENJSON`, `DELETE x FROM ... JOIN`, `ISJSON`, `dbo.` prefixes); 8 ordered migrations with `GO` batches; a custom runner (`server/db/migrate.js`).
- **Tests**: `npm test` runs three pure unit tests that never touch a database (CI has no database service).
- **In-process timers**: `server/index.js` runs a cleanup query on start and **every 5 minutes** (`setInterval`); `express-rate-limit` uses its default in-memory store.

## R-1 Why the SQL bill is probably high (hypothesis to confirm in the baseline)

- **Finding**: serverless Azure SQL only auto-pauses when there are no open sessions and no activity. The app keeps a connection pool open and runs a cleanup query every 5 minutes, so the database is most likely **never paused** and is billed at least its minimum vCores around the clock. Microsoft documents that open sessions are the most common reason a serverless database fails to pause.
- **Implication 1**: the "wake-up takes up to a minute" problem in `pool.js` only appears after rare pauses, but the cost problem is constant.
- **Implication 2**: a PostgreSQL server that is simply always on will not be cheaper because of pausing; it is cheaper because a small burstable instance has a much lower floor than serverless vCores. The cost target (SC-001) must be proven with real numbers, not assumed.
- **Action**: the baseline task records, per resource, the last full month's cost, the serverless min/max vCores, the auto-pause setting and the paused hours.

## R-2 Control option the owner should see: cheapest Azure SQL tier

- **Indication**: the DTU "Basic" tier (5 DTU, 2 GB) is listed at about 5 USD/month in older sources (not verified against the current calculator). If the data fits in 2 GB, staying on Azure SQL Basic could be **cheaper than PostgreSQL B1ms (~15 USD compute plus storage)** and would need no code migration.
- **Decision**: the owner asked for PostgreSQL, and FR-001 stands. The plan therefore adds a **cost gate** (FR-013): the projected PostgreSQL cost is compared with the current cost *and* with the cheapest viable Azure SQL tier, and the owner confirms before cutover. This is information, not a change of scope.
- **Alternatives considered**: lowering serverless minimum vCores (no code change, partial saving); DTU Basic/Standard S0; the Azure SQL free offer (limits unverified). All rejected as the primary path because the request is explicit, but kept as the comparison baseline.

## R-3 PostgreSQL service and version

- **Decision**: Azure Database for PostgreSQL **Flexible Server**, **Burstable B1ms** (1 vCore, 2 GiB), PostgreSQL **16 or newer**, region **Spain Central** (EU residency, FR-009).
- **Rationale**: lowest fixed floor (~15 USD/month compute in Spain Central per an aggregator, storage billed separately); 16+ provides the `IS JSON` predicate used to keep the JSON-validity rules; Burstable is adequate for a single-store tool (handful of users).
- **Alternatives**: General Purpose D2s (much dearer, rejected); self-hosted PostgreSQL in a container (backup, patching and security burden for a legal-evidence store, rejected); stop/start scheduling (a stopped flexible server restarts itself after 7 days and the 5-minute timer makes it moot, rejected).
- **Open check**: confirm B1ms availability and price for Spain Central in the calculator; confirm the minimum storage allocation.

## R-4 Driver and authentication

- **Decision**: `pg` (node-postgres) replaces `mssql`/`tedious`. Authentication is Microsoft Entra only: the App
  Service's system-assigned Managed Identity is a database role; the access token is the password. The token is
  requested with `@azure/identity` (already a dependency) for scope `https://ossrdbms-aad.database.windows.net/.default`
  and given to `pg.Pool` as an **async `password` function**, so every new connection gets a fresh token (the property
  the `azure-active-directory-default` mode gives today).
- **Rationale**: avoids adding `@azure/postgresql-auth` (Microsoft's helper package) for about ten lines of code; no secret in settings (FR-008).
- **Local development**: a plain password mode against a local PostgreSQL, mirroring the old `SQL_AUTH_MODE=sql` escape hatch. Never enabled in production.
- **Alternatives**: `@azure/postgresql-auth` (extra dependency, rejected); password in Key Vault (violates FR-008, rejected).
- **Setup requirement**: an Entra administrator creates the database role for the identity (`pgaadauth_create_principal`) and grants it only the table privileges the app needs.

## R-5 SQL Server behaviours that PostgreSQL does not reproduce by default

| SQL Server behaviour (silent today) | Effect if ignored | Decision |
|---|---|---|
| Default collation is case-insensitive | `dni_nie` uniqueness and `=` matches (client upsert, pet upsert, microchip, names) become case-sensitive: duplicate clients possible | Unique index on `upper(dni_nie)`; client upsert conflicts on `upper(dni_nie)`; pet name and microchip comparisons use `lower(...)` on both sides. No `citext` extension (needs extension allow-listing) |
| `DECIMAL` returned to JS as numbers | `pg` returns `numeric` as strings, so API JSON would change (`"12.50"` vs `12.5`) | Register a `numeric` type parser that returns `Number` (values fit: `DECIMAL(8,2)` maximum) |
| `DATE` returned as a UTC-midnight `Date` | `pg` returns a local-midnight `Date`; `toISOString().slice(0,10)` could shift a day | Register a `date` parser that returns the raw `YYYY-MM-DD` string (mappers already accept strings) |
| `DATETIME2(3)` stored as naive UTC | Wrong instants if loaded as local time | Column type `timestamptz(3)`; the copy tool loads the JS `Date` (UTC) so instants are exact |
| `BIT` | none | `boolean` |
| `NVARCHAR(MAX)` JSON text parsed with `JSON.parse` in `mappers.js` | `jsonb` would return objects and break `parseJsonColumn`, and would reorder keys (evidence bytes change) | Keep `text`; enforce validity with `CHECK (col IS JSON)`; legal evidence stays byte-identical |
| `OUTPUT inserted.id` | syntax | `RETURNING id` |
| `MERGE ... OUTPUT` | syntax; no `RETURNING` on `MERGE` before PostgreSQL 17 | Clients: `INSERT ... ON CONFLICT ((upper(dni_nie))) DO UPDATE ... RETURNING id`. Pets (no unique key, conditional microchip match): one statement with a data-modifying CTE (`UPDATE ... RETURNING`, then `INSERT ... WHERE NOT EXISTS`). Race behaviour equals today's `MERGE` without `HOLDLOCK` |
| `OPENJSON(@ids)` used to avoid the 2100-parameter cap | n/a | `visita_id = ANY($1::text[])` with a JS array; no cap |
| `DELETE t FROM t JOIN m` | syntax | `DELETE FROM t USING m WHERE ...` |
| Filtered unique index `WHERE tipo = 'manipulacion'` | none | partial unique index (supported) |
| `ISJSON(col) = 1` checks | n/a | `col IS JSON` (PostgreSQL 16+) |
| `ALTER COLUMN` and dropping a dependent CHECK (migration 0008) | n/a | the baseline is written in its end state |

## R-6 Keeping the code change small: call-surface compatibility in `server/db/pool.js`

- **Decision**: keep the `mssql`-style surface the routes already use (`pool.request().input(name, type, value).query(sql)`, `recordset`, `rowsAffected`, a `Transaction` with `begin/commit/rollback`, and inert `sql.NVarChar` / `sql.Decimal(...)` type tokens) and implement it on top of `pg` in one small module that rewrites `@name` placeholders to `$n`. Route code then changes only in its SQL text.
- **Rationale**: 272 `.input()` calls and 14 transaction uses sit in legal-evidence code paths; rewriting every call site multiplies regression risk and review effort, while the translation is about 60 lines and unit-testable without a database. The type tokens are ignored (PostgreSQL infers parameter types; the numeric/date parsers handle results).
- **Constitution fit**: this is an abstraction, so it is recorded in Complexity Tracking with the simpler alternative rejected. It carries a `shortcut:` comment and can be removed when the routes are next touched.
- **Alternatives**: rewrite all call sites to `pool.query(text, values)` (cleaner end state, much larger diff, rejected for this release); an ORM or query builder (new dependency and paradigm, rejected).
- **Placeholder translator rules**: replace `@identifier` outside single-quoted string literals and `--` comments; reuse the same `$n` for repeated names; throw if a placeholder has no `.input()`.

## R-7 Schema and migrations

- **Decision**: one new baseline `server/db/migrations/0001_baseline.sql` containing the **end state of old migrations
  0001–0008** in PostgreSQL syntax (no `dbo.` prefix, schema `public`), applied by a rewritten `migrate.js` (`pg`, one
  transaction per file, `__migrations` table, no `GO` splitting). The old SQL Server migrations are removed from `main`
  in the same change and stay available through a git tag `pre-postgres` (the rollback application version points at the
  old database).
- **Rationale**: the new database starts empty and receives data from the copy tool; replaying eight historical migrations (including a drop-and-recreate of a CHECK) adds nothing. Future changes continue as `0002_*.sql`, `0003_*.sql`, and so on (FR-007).
- **Alternatives**: translate all eight files one by one (more work, same result, rejected); keep both sets (dead code on `main`, rejected).

## R-8 Data copy and verification tool

- **Decision**: a one-off Node tool `server/db/tools/copy-from-sqlserver.js` with commands `copy` and `verify`, reading
  from SQL Server (`mssql`) and writing to PostgreSQL (`pg`). `copy` runs in **one PostgreSQL transaction**, loads
  tables in foreign-key order and refuses to run against a non-empty target. `verify` compares per-table row counts and
  a **per-row SHA-256 of a canonical form** computed on both sides (fixed column order; instants as ISO-8601 with
  milliseconds; dates as `YYYY-MM-DD`; numerics as fixed-scale strings; booleans as `true`/`false`; text as is) and
  prints a pass/fail report listing differing ids.
- **Rationale**: SC-002 demands zero differences with proof; the canonical-hash comparison is database-agnostic and also covers the large signature text columns.
- **Dependencies**: `mssql` stays as a **devDependency** until the acceptance period ends; the tool and the dependency are then deleted (cleanup task) so `main` carries no dead code.
- **Alternatives**: Azure Database Migration Service (hides per-row verification, heavy for this scale, rejected); `bcp`/CSV export (loses type fidelity for timestamps and decimals); `pgloader` (not available by default on the operator's machine and its type casts are harder to audit).

## R-9 Cutover and rollback (US2)

- **Decision (revised 2026-12-10)**: the old web app and the new container app are two separate deployments, so the
  switch never redeploys code. **Offline** cutover in a store-closed window: (1) announce; (2) stop the old web app
  (`az webapp stop`), which stops every write to SQL; (3) wait 10 minutes so every open signing session passes its
  expiry (`EXPIRY_MS` in `server/lib/signingSession.js`); (4) deactivate the new app's revision so its cleanup timer
  cannot change rows during the copy; (5) `copy` into the empty PostgreSQL and (6) `verify`, both as runs of the
  operations job (R-15); (7) activate the new revision and run the quickstart S4 flows on the new address; (8) re-point
  the counter workstations and tablets to the new address; (9) reopen and record the cutover instant. Expected
  duration under 30 minutes; the rehearsal measures the copy and verify time.
- **Open signing sessions (FR-017)**: no write to SQL is needed. After step 3 they are expired; when the new revision
  starts, its cleanup (`limpiarSesionesCombinadas`) marks the expired combined sessions as `expirada` and clears their
  payload, and the other sessions are already treated as expired by their `expira_en`. Tablets still on the old
  address reach a stopped app; staff resend from the new address.
- **Rollback**: the old web app and SQL database are untouched. Going back means re-pointing the devices to the old
  address and starting the old web app (`az webapp start`), with no deployment. Before the old web app starts, the
  new revision is deactivated and the job runs a full `verify`: SQL still holds the state at the cutover instant,
  so its mismatching ids are exactly the rows created, changed or deleted on PostgreSQL since then (including
  deliveries of earlier visits, consent revocations and data suppressions); `verify --since <instant>` adds the
  creation times of the new ones. Staff re-apply revocations and suppressions first, then the rest; the decision
  window is limited to the first store day to keep that list short.
- **Rehearsal (FR-015)**: on the new infrastructure before it is opened to staff, outside store hours so the source does
  not change while `copy` and `verify` run (no write freeze on production is needed for a read). After the rehearsal
  the new database is dropped and recreated, migrations and roles are applied again, and the real switch copies from
  scratch. The server's automatic backups keep the rehearsal copy until the retention ends; the date is recorded.
- **Retirement**: after the 7-day acceptance period the old resources are deleted one by one from a named list (web
  app, its App Service plan, SQL server and database, the SQL private endpoint and its DNS record, anything used only by
  them), never the resource group; the storage account and the new resources are checked afterwards (FR-019, SC-009).
- **Alternatives**: online replication or dual-write (needless complexity for a single-store tool and a risk to evidence integrity, rejected).

## R-10 Backups and recovery on the new database (FR-010, SC-008)

- **Decision**: use the service's automatic backups with point-in-time restore; set retention to **at least the current database's retention** (read in the baseline task) and not below 7 days; perform one **restore to a new server** during the rehearsal and run `verify`-style counts against it.
- **Open check**: the retention actually configured on the current SQL database.

## R-11 Network exposure (FR-009)

- **Decision**: **private access** (VNet-integrated flexible server) in the existing VNet, in a new subnet delegated to PostgreSQL flexible servers, with its private DNS zone; public network access **disabled** from day one. The Container Apps environment is created inside the same VNet
  (R-12), so the app and the operations job reach the server privately.
- **Rationale**: stricter than today (SQL public access is still on); satisfies "not wider than today".
- **Container hosting subnet**: the Container Apps environment (workload profiles type, Consumption profile) needs its
  own subnet delegated to `Microsoft.App/environments`, at least `/27`, chosen before creation because it cannot be
  resized; its ranges must not overlap the `100.100.x.x` ranges the environment reserves. Both new subnets go in
  `azu-vnet-np-01` (clarification 2026-12-10), so the existing private DNS links and the storage account stay
  reachable. **Open check**: whether the storage account restricts network access (firewall rule for the App Service
  subnet or private endpoint); if it does, the new subnet must be allowed before the rehearsal.
- **Risk**: the VNet is pre-provisioned by the landing zone; creating delegated subnets may need approval. **Fallback**: public access restricted to the Container Apps environment's outbound address plus Entra-only authentication, recorded as a time-boxed exception. A VNet-integrated server cannot later be switched to public access (or the reverse), so the choice is made before creation.

## R-12 Hosting: move to Container Apps (US3, US4; owner's decision 2026-12-10)

| Topic | App Service (today) | Azure Container Apps (consumption) |
|---|---|---|
| Pricing model | Fixed monthly plan price independent of use (plan SKU to be read in the baseline) | Per-second vCPU/GiB plus requests; free monthly grant of 180,000 vCPU-s, 360,000 GiB-s and 2 M requests per subscription; a reduced idle rate applies to replicas kept above the minimum but inactive. Exact per-second rates were not retrievable |
| Idle behaviour | Always running | Can scale to zero (cold start on the first request) or keep `minReplicas: 1` |
| Staff sign-in | Easy Auth (Entra) with `X-MS-CLIENT-PRINCIPAL-NAME` | Built-in authentication with Entra, the same system as App Service; Microsoft Q&A and Tech Community examples read `X-MS-CLIENT-PRINCIPAL-NAME`, so `server/middleware/auth.js` needs no change; S11 still checks `creado_por` before the switch |
| Private DB access | Regional VNet integration, already working | The environment must be created inside a VNet; the network of an existing environment cannot be changed afterwards |
| Identity to DB and Blob | System-assigned identity, working | Managed identity supported; the Blob user-assigned identity must be re-attached |
| Deployment | Manual zip deploy, Oryx build on the server | Build an image (Dockerfile), a registry (Azure Container Registry Basic adds a fixed cost) and revisions; rollback is a revision switch |
| In-process 5-minute timer and in-memory rate limits | Single instance, fine | Only valid with `maxReplicas: 1`; scale-to-zero would **stop the timer**, so personal data in expired combined sessions could outlive its allowed period (FR-024) unless `minReplicas: 1` or the cleanup moves to a scheduled job |
| URL | `*.azurewebsites.net` host, present in the Entra redirect URI, tablet bookmarks and QR codes | New default host; the redirect URI, bookmarks and shown QR codes must change (FR-025) |

- **Decision**: the owner chose to move (clarification 2026-12-10), so the provisional "stay" recommendation of
  2026-11-24 is withdrawn. Hosting and database switch together (FR-022): the old web app keeps running on SQL with
  its current code, and the container app runs the PostgreSQL build, so neither ever talks to the other's database.
- **Design**:
  - Container Apps environment of the workload profiles type with the Consumption profile, inside `azu-vnet-np-01`
    (subnet in R-11), external ingress (public HTTPS like today's web app, protected by built-in authentication),
    region Spain Central (Container Apps is generally available there).
  - One container app, single revision mode, `minReplicas = maxReplicas = 1`: no cold start for the tablets, the
    5-minute cleanup timer and the in-memory rate limiter stay correct (FR-024). During a revision update two replicas
    overlap for a few seconds; both the cleanup and the limiter tolerate that.
  - Built-in authentication with the existing Entra app registration: add the new redirect URI
    `https://<app host>/.auth/login/aad/callback`, the unauthenticated action and excluded paths copied from the old
    web app's current setting (read with `az webapp auth show` before creating the app, not assumed), the client secret
    stored as a Container Apps secret (today it is an App Service setting). "Assignment required" lives on the
    enterprise application and therefore applies to both hosts.
  - Address: the default `*.azurecontainerapps.io` host (clarification 2026-12-10). Signing links and QR codes use
    `window.location.origin` (`DispositivoFirma.jsx`, `Login.jsx`), so they follow the new host with no code change;
    only saved bookmarks are re-pointed during the switch (FR-025).
  - Identity: the existing user-assigned identity used for Blob is attached to the container app and also used for
    PostgreSQL (`AZURE_CLIENT_ID` = its client id, `PG_USER` = its name) and for pulling the image (`AcrPull`). It
    exists before the app is created, which a system-assigned identity does not, so the first image pull works.
  - Logs: the environment sends console logs to a new Log Analytics workspace with 30-day retention (the app logs no
    personal data, R-13).
  - `server/index.js` already sets `trust proxy` and reads `PORT` (default 8080), so it runs unchanged behind the
    Container Apps ingress.
- **Alternatives considered**: App Service for Containers (same price model as App Service, adds image work with no
  benefit, rejected); Azure Kubernetes Service (far beyond the scale, rejected); Static Web Apps plus Functions (a
  rewrite, rejected); scale to zero (stops the cleanup timer and adds cold starts on tablets, rejected).

## R-13 Security review gate (constitution: networked backend changes)

- **Decision**: before the real cutover, a written checklist covers: no public database endpoint; Entra-only database
  authentication with a least-privilege role (table `SELECT/INSERT/UPDATE/DELETE`, no DDL at runtime; migrations run
  under the administrator identity); no personal data in logs or error messages; TLS enforced (`sslmode=require`);
  encrypted backups (service default); no secret in settings.
- **Added for container hosting**: unauthenticated requests to `/api/*` on the new host return 401 and `/` behaves
  as on the old host; the
  registry has its admin user disabled and only the app identity can pull; the operations job identity is the only
  extra database administrator and is removed at retirement; the authentication secret is a Container Apps secret,
  not a plain variable; the storage account network rules admit only the subnets that need them.
- **Accepted exception (S1)**: ACR Basic has a public endpoint and no private endpoint. It holds the image (code),
  never personal data, requires Entra authentication and has its admin user disabled; the review lists it and the
  owner accepts it, or the registry moves to Premium with a private endpoint (higher monthly cost).
- **Specific code finding**: `server/middleware/errorHandler.js` returns `err.message` to the client and logs the whole error. `pg` messages for constraint violations can include key values (for example `Key (dni_nie)=(...) already exists`). The handler must map database errors to a generic message and log only name and code, as `index.js` already does for the cleanup job (FR-028).

## R-14 Test strategy

- **Decision**: (1) a unit test for the placeholder translator and the `numeric`/`date` parsers (pure functions, no mocks), added to `tests/unit/`; (2) the copy tool's `verify` as the data-integrity test, run on the rehearsal and on the real cutover; (3) the manual end-to-end flows of `quickstart.md` on the counter device and tablet (constitution Principle II); (4) a rollback rehearsal.
- **Rationale**: CI has no database service and the project policy is manual verification as the primary gate; adding a PostgreSQL service container to CI is optional and deferred.
- **Alternatives**: mocking `pg` (contrary to Principle II for persistence tests); containerised integration tests in CI (valuable, deferred as out of scope).

## R-15 Operations job inside the network (migrations, database roles, copy and verify)

- **Problem**: the new PostgreSQL server has no public access, and the copy must reach both databases privately. The
  earlier plan needed a machine inside the VNet.
- **Decision**: a Container Apps **job** (manual trigger) in the same environment, using the same image with a
  different command: `npm run db:migrate`, the role script, `copy`, `verify --json`, `verify --since`. It runs with a
  separate user-assigned identity (`AZURE_CLIENT_ID`) that is a second Entra administrator of the PostgreSQL server and
  a read-only user (`db_datareader`) on the SQL database. Results are read from the job's logs, which contain counts,
  table names and ids only; `REPORT_DIR=/tmp/migration-reports` because the image's working directory is read-only
  for the container user. Cost: per second of execution, negligible.
- **Roles**: a new migration creates a `NOLOGIN` group role `consent_app` with `SELECT, INSERT, UPDATE, DELETE` on the
  application tables and default privileges for future tables, so grants stay environment-independent. A small script
  `server/db/tools/create-app-login.js` (run by the job) creates the Entra login for the app identity with
  `pgaadauth_create_principal` in the `postgres` database and grants it `consent_app`.
- **Dependency**: `mssql` moves back from devDependencies to dependencies until retirement, because the image installs
  production dependencies only; it is removed with the copy tool after acceptance.
- **Alternatives**: temporary VM with Bastion (extra cost and an exposed admin surface, rejected); temporary public
  access on PostgreSQL (breaks FR-009, rejected); `psql` in the image (larger image for two statements, rejected).

## R-16 Image, registry and publishing (FR-026)

- **Decision**: a `Dockerfile` with two stages on `node:22-slim`: build stage `npm ci` (its `postinstall` runs the Vite
  build); runtime stage `npm ci --omit=dev --ignore-scripts` (the `postinstall` build would fail without Vite), copies
  `server/`, `dist/` and `package*.json`, runs as the `node` user on port 8080 with `node server/index.js`. A
  `.dockerignore` excludes `node_modules`, `dist`, `.git`, `.env*` and `migration-reports`.
- **Registry**: Azure Container Registry Basic, admin user disabled, pull through the app identity. The image is built
  in Azure with `az acr build` (no local Docker), tagged with the git commit. Publishing a version is `az acr build`
  plus `az containerapp update --image <tag>`; going back is the same command with the previous tag. Basic has no
  private endpoint: the registry holds code, never personal data, and requires Entra authentication.
- **Alternatives**: a public registry (would publish the code, rejected); GitHub Container Registry (needs a personal
  token stored as a secret, rejected); `az containerapp up --source` (creates its own registry and names, less
  predictable for the retirement list, rejected).

## Summary of decisions

| ID | Decision |
|---|---|
| R-1 | Treat "timer keeps serverless DB awake" as the likely cause; confirm in baseline |
| R-2 | Keep PostgreSQL (owner's request) but add a cost gate against the cheapest Azure SQL tier |
| R-3 | Flexible Server, Burstable B1ms, PostgreSQL 16+, Spain Central |
| R-4 | `pg` plus Entra token from `@azure/identity` as async password; local password mode for dev |
| R-5 | Reproduce silent SQL Server behaviours: upper-case unique index, numeric/date parsers, text JSON with `IS JSON` |
| R-6 | `mssql`-compatible call surface over `pg` in `pool.js`; routes change only their SQL text |
| R-7 | Single `0001_baseline.sql` in PostgreSQL syntax, new runner, old migrations kept under tag `pre-postgres` |
| R-8 | One-off `copy`/`verify` tool with canonical per-row hashes; `mssql` dev-only until retirement |
| R-9 | Offline cutover between two separate deployments; rollback = re-point devices and restart the old web app |
| R-10 | Automatic backups at least as long as today's, one restore rehearsal |
| R-11 | Private access, public access disabled; two new delegated subnets in the existing VNet; documented fallback |
| R-12 | Move to Container Apps (owner, 2026-12-10): workload profiles environment in the existing VNet, one replica, built-in Entra auth, default address |
| R-13 | Security gate plus fix for `errorHandler` leaking database messages |
| R-14 | Translator unit test, `verify`, manual flows, rollback rehearsal |
| R-15 | Container Apps job with its own identity runs migrations, the app login script, `copy` and `verify` inside the VNet |
| R-16 | Two-stage `node:22-slim` image, ACR Basic built with `az acr build`, publish and roll back by image tag |
