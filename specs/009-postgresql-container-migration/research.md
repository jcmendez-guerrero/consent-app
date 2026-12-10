# Research: PostgreSQL Migration and Hosting Evaluation

**Feature**: 009-postgresql-container-migration | **Date**: 2026-11-24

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

- **Decision**: `pg` (node-postgres) replaces `mssql`/`tedious`. Authentication is Microsoft Entra only: the App Service's system-assigned Managed Identity is a database role; the access token is the password. The token is requested with `@azure/identity` (already a dependency) for scope `https://ossrdbms-aad.database.windows.net/.default` and given to `pg.Pool` as an **async `password` function**, so every new connection gets a fresh token (the property the `azure-active-directory-default` mode gives today).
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

- **Decision**: one new baseline `server/db/migrations/0001_baseline.sql` containing the **end state of old migrations 0001–0008** in PostgreSQL syntax (no `dbo.` prefix, schema `public`), applied by a rewritten `migrate.js` (`pg`, one transaction per file, `__migrations` table, no `GO` splitting). The old SQL Server migrations are removed from `main` in the same change and stay available through a git tag `pre-postgres` (the rollback application version points at the old database).
- **Rationale**: the new database starts empty and receives data from the copy tool; replaying eight historical migrations (including a drop-and-recreate of a CHECK) adds nothing. Future changes continue as `0002_*.sql`, `0003_*.sql`, and so on (FR-007).
- **Alternatives**: translate all eight files one by one (more work, same result, rejected); keep both sets (dead code on `main`, rejected).

## R-8 Data copy and verification tool

- **Decision**: a one-off Node tool `server/db/tools/copy-from-sqlserver.js` with commands `copy` and `verify`, reading from SQL Server (`mssql`) and writing to PostgreSQL (`pg`). `copy` runs in **one PostgreSQL transaction**, loads tables in foreign-key order and refuses to run against a non-empty target. `verify` compares per-table row counts and a **per-row SHA-256 of a canonical form** computed on both sides (fixed column order; instants as ISO-8601 with milliseconds; dates as `YYYY-MM-DD`; numerics as fixed-scale strings; booleans as `true`/`false`; text as is) and prints a pass/fail report listing differing ids.
- **Rationale**: SC-002 demands zero differences with proof; the canonical-hash comparison is database-agnostic and also covers the large signature text columns.
- **Dependencies**: `mssql` stays as a **devDependency** until the acceptance period ends; the tool and the dependency are then deleted (cleanup task) so `main` carries no dead code.
- **Alternatives**: Azure Database Migration Service (hides per-row verification, heavy for this scale, rejected); `bcp`/CSV export (loses type fidelity for timestamps and decimals); `pgloader` (not available by default on the operator's machine and its type casts are harder to audit).

## R-9 Cutover and rollback (US2)

- **Decision**: **offline** cutover in a store-closed window: (1) announce; (2) stop writes (maintenance response or scale the app to zero instances); (3) cancel open signing sessions; (4) final `copy` into the empty PostgreSQL; (5) `verify`; (6) deploy the PostgreSQL build; (7) smoke test the quickstart flows; (8) reopen. Expected duration under 30 minutes for a single-store dataset; the rehearsal measures the real figure.
- **Open signing sessions**: they hold personal data only until expiry; the operator cancels every `esperando/conectada/firmada` session at step 3 (cancelling already nulls payload and result) and staff resend after reopening (FR-017).
- **Rollback**: the old SQL database is untouched and still accepts writes. Going back means redeploying the tagged previous release (`pre-postgres`) with the old settings. Records created on PostgreSQL after the cutover are listed by `verify --since <instant>` (a read-only listing of consents, visits, clients and pets created after the cutover) and re-entered or replayed; the decision window is limited to the first store day to keep that list short.
- **Retirement**: after the agreed acceptance period (default 30 days) the SQL database and its private endpoint are deleted and the deletion is recorded (FR-019, SC-009).
- **Alternatives**: online replication or dual-write (needless complexity for a single-store tool and a risk to evidence integrity, rejected).

## R-10 Backups and recovery on the new database (FR-010, SC-008)

- **Decision**: use the service's automatic backups with point-in-time restore; set retention to **at least the current database's retention** (read in the baseline task) and not below 7 days; perform one **restore to a new server** during the rehearsal and run `verify`-style counts against it.
- **Open check**: the retention actually configured on the current SQL database.

## R-11 Network exposure (FR-009)

- **Decision**: **private access** (VNet-integrated flexible server) in the existing VNet, in a new subnet delegated to PostgreSQL flexible servers, with its private DNS zone; public network access **disabled** from day one. The App Service already has VNet integration.
- **Rationale**: stricter than today (SQL public access is still on); satisfies "not wider than today".
- **Risk**: the VNet is pre-provisioned by the landing zone; creating a delegated subnet may need approval. **Fallback**: public access restricted to the App Service outbound addresses plus Entra-only authentication, recorded as a time-boxed exception. A VNet-integrated server cannot later be switched to public access (or the reverse), so the choice is made before creation.

## R-12 Hosting evaluation: App Service vs Container Apps (US3)

| Topic | App Service (today) | Azure Container Apps (consumption) |
|---|---|---|
| Pricing model | Fixed monthly plan price independent of use (plan SKU to be read in the baseline) | Per-second vCPU/GiB plus requests; free monthly grant of 180,000 vCPU-s, 360,000 GiB-s and 2 M requests per subscription; a reduced idle rate applies to replicas kept above the minimum but inactive. Exact per-second rates were not retrievable |
| Idle behaviour | Always running | Can scale to zero (cold start on the first request) or keep `minReplicas: 1` |
| Staff sign-in | Easy Auth (Entra) with `X-MS-CLIENT-PRINCIPAL-NAME` | Built-in authentication (also called Easy Auth) with Entra; third-party guides document the same identity headers, but no official page confirmed the header names, so it must be tested before relying on `creado_por` |
| Private DB access | Regional VNet integration, already working | The environment must be created inside a VNet; the network of an existing environment cannot be changed afterwards |
| Identity to DB and Blob | System-assigned identity, working | Managed identity supported; the Blob user-assigned identity must be re-attached |
| Deployment | Manual zip deploy, Oryx build on the server | Build an image (Dockerfile), a registry (Azure Container Registry Basic adds a fixed cost) and revisions; rollback is a revision switch |
| In-process 5-minute timer and in-memory rate limits | Single instance, fine | Only valid with `maxReplicas: 1`; scale-to-zero would **stop the timer**, so personal data in expired combined sessions could outlive its allowed period (FR-024) unless `minReplicas: 1` or the cleanup moves to a scheduled job |
| URL | `*.azurewebsites.net` host, present in the Entra redirect URI, tablet bookmarks and QR codes | New default host; the redirect URI, bookmarks and shown QR codes must change (FR-025) |

- **Provisional recommendation (the owner confirms with numbers, FR-021)**: **keep App Service for this release and decouple the hosting decision from the database cutover.** Reasons: (1) two simultaneous infrastructure changes on a legal-evidence system make rollback ambiguous; (2) the stated pain is the *SQL* cost; (3) a Container Apps replica kept at `minReplicas: 1` (needed for the cleanup timer and to avoid tablet cold starts) plus a registry is likely close to the price of a small App Service plan, so the saving may be small or negative; (4) the move adds a Dockerfile, a registry, an image pipeline and an Entra/URL change the app does not need today.
- **When "move" would win**: the current plan is larger than a Basic/B1 size, or the owner values revision-based rollback and the free grant brings the bill clearly below the plan price. The decision record recomputes this with the baseline and the calculator and ends in one recommendation.
- **If "move" is approved (US4 design)**: single-container image from `node:22-slim` (`npm ci`, `vite build`, `node server/index.js`); a Container Apps environment inside the existing VNet; `minReplicas = maxReplicas = 1`; built-in Entra authentication replicating the App Service app registration with a new redirect URI; the user-assigned identity reused for Blob; the same environment variables; cutover by redirect and re-pointing the Entra redirect URI; the old App Service kept stopped for the acceptance period. No scale-out, so the timer and the rate limiter stay correct.
- **Alternatives considered**: App Service for Containers (same price model as App Service, adds image work with no benefit, rejected); Azure Kubernetes Service (far beyond the scale, rejected); Static Web Apps plus Functions (a rewrite, rejected).

## R-13 Security review gate (constitution: networked backend changes)

- **Decision**: before the real cutover, a written checklist covers: no public database endpoint; Entra-only database authentication with a least-privilege role (table `SELECT/INSERT/UPDATE/DELETE`, no DDL at runtime; migrations run under the administrator identity); no personal data in logs or error messages; TLS enforced (`sslmode=require`); encrypted backups (service default); no secret in settings.
- **Specific code finding**: `server/middleware/errorHandler.js` returns `err.message` to the client and logs the whole error. `pg` messages for constraint violations can include key values (for example `Key (dni_nie)=(...) already exists`). The handler must map database errors to a generic message and log only name and code, as `index.js` already does for the cleanup job (FR-028).

## R-14 Test strategy

- **Decision**: (1) a unit test for the placeholder translator and the `numeric`/`date` parsers (pure functions, no mocks), added to `tests/unit/`; (2) the copy tool's `verify` as the data-integrity test, run on the rehearsal and on the real cutover; (3) the manual end-to-end flows of `quickstart.md` on the counter device and tablet (constitution Principle II); (4) a rollback rehearsal.
- **Rationale**: CI has no database service and the project policy is manual verification as the primary gate; adding a PostgreSQL service container to CI is optional and deferred.
- **Alternatives**: mocking `pg` (contrary to Principle II for persistence tests); containerised integration tests in CI (valuable, deferred as out of scope).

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
| R-9 | Offline cutover, rehearsal, rollback by redeploying the tagged release |
| R-10 | Automatic backups at least as long as today's, one restore rehearsal |
| R-11 | Private access, public access disabled; documented fallback |
| R-12 | Provisional: stay on App Service now; the decision record decides; US4 design ready if approved |
| R-13 | Security gate plus fix for `errorHandler` leaking database messages |
| R-14 | Translator unit test, `verify`, manual flows, rollback rehearsal |
