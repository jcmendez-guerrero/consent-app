# Quickstart: Validating the PostgreSQL Migration and the Move to Container Apps

**Feature**: 009-postgresql-container-migration | Each scenario states its prerequisite, what to run, and the expected outcome. References: [data-model.md](data-model.md), [contracts/db-access.md](contracts/db-access.md), [contracts/data-copy-cli.md](contracts/data-copy-cli.md), [contracts/runtime-config.md](contracts/runtime-config.md).

## S0 – Baseline, cost gate and decision record (before any new resource)

- **Prerequisite**: read access to Azure Cost Management and the resources in `DEPLOYMENT.md`.
- **Run**: record the cost baseline per [data-model.md](data-model.md) §4 for the last full billing month; compute
  the projection of the new setup (PostgreSQL B1ms, Container Apps with one replica, ACR Basic, Log Analytics) and,
  for reference, the cheapest Azure SQL tier; write the hosting decision record.
- **Expect**: the owner approves the projection (FR-012, FR-013) and confirms the decision record (FR-020, SC-007).
  If the new setup is not cheaper, the owner decides whether to continue.

## S1 – Local build on PostgreSQL

- **Prerequisite**: a local PostgreSQL 16+ (for example in a container), `PG_AUTH_MODE=password` against `localhost`.
- **Run**: `npm install`, `npm run db:migrate`, `npm test`, `npm run build`, `npm start`.
- **Expect**: migrations apply on an empty database and are recorded; re-running reports them as already applied; unit tests (including the placeholder translator) pass; the server starts and the periodic cleanup logs no error.

## S2 – Dialect and rule checks on the local database

- **Run** (through the UI or API on the local build): create a client with national ID `x1234567a` then another with `X1234567A`; create two pets with the same name and different microchips; create a visit with two handling surcharges; send invalid JSON in a JSON field.
- **Expect**: the second client is treated as the same client (upsert), not a duplicate row; two distinct pets are kept; the second handling surcharge is rejected; invalid JSON is rejected; prices come back as numbers (`12.5`), dates as `YYYY-MM-DD`.

## S3 – Rehearsal: copy and verify on the new infrastructure

- **Prerequisite**: new resources created ([contracts/runtime-config.md](contracts/runtime-config.md)); empty
  database with migrations and the app login applied by the operations job; outside store hours, so the source does
  not change during the run.
- **Run**: the operations job with `copy`, then with `verify --json`
  ([contracts/data-copy-cli.md](contracts/data-copy-cli.md)); time each run; read the report from the job's logs.
- **Expect**: `copy` exits 0; `verify` exits 0 with every table `OK`, identical counts and zero mismatching ids
  (SC-002); copy plus verify time recorded as the core of the switch window.

## S4 – End-to-end flows on the new address (real counter device and tablet)

On the new address, with the rehearsal copy of the data, exercise, as in constitution Principle II:

1. Consent for a new client and pet; consent PDF; signature capture on the tablet.
2. Intake (Ficha de Ingreso) with the consent guard: a pet without active consent cannot be admitted.
3. Delivery (Ficha de Entrega) with the late-pickup surcharge shown inline.
4. Combined consent-and-intake with one signature on the store device.
5. Visit charges and contacts; paper consent upload to storage, and opening a file uploaded before the copy
   (the kept storage account).
6. Contact lookup against the external CRM (if configured).
7. Privacy rights: export JSON, revoke a consent, full suppression of a test client (and its stored files).
8. Open an old consent signed before the copy: signature, date, legal version and fingerprint equal the originals.

**Expect**: every flow behaves as on production today; no error shown to staff contains personal data; page load under 2 s (SC-004, SC-005).

## S5 – Idle behaviour

- **Run**: leave the new app and database idle for at least 8 hours, then open the app.
- **Expect**: first response under 5 seconds (SC-005); no wake-up delay from the database.

## S6 – Backup restore

- **Run**: restore the new PostgreSQL server to a new server at a point within the last 24 hours (while it still
  holds the rehearsal copy); compare the per-table counts with the rehearsal report; delete the restored server.
- **Expect**: restore succeeds; counts match the source at that time (SC-008, FR-010).

## S7 – Switch rehearsal and way-back rehearsal

- **Run**: follow `records/cutover-plan.md` on the new infrastructure without stopping production: deactivate and
  reactivate the new revision, run `copy` and `verify` (S3), run S4, re-point one test device to the new address and
  back. Then rehearse the way back: create a few test records on the new address and change one copied record,
  deactivate the revision, run the job with a full `verify` and with `verify --since <rehearsal instant>`, and time
  re-pointing the devices to the old address. Finally drop and recreate the new database, apply migrations and the
  app login again, and record the date the rehearsal backups expire.
- **Expect**: estimated unavailability (stop, 10-minute wait, copy, verify, smoke test, re-pointing) ≤ 30 minutes
  (SC-003); way back ≤ 30 minutes with the post-cutover list produced, the changed record included (SC-006); the new
  database is empty afterwards.

## S8 – Security review checklist (before production)

- **Run**: walk the checklist of [research.md](research.md) R-13 and `records/security-review.md` on the new
  resources.
- **Expect**: no public database endpoint; Entra-only authentication with a least-privilege role; same unauthenticated
  behaviour as the old host and 401 on `/api/clientes`; registry admin user disabled and its public endpoint accepted
  by the owner as a listed exception; no personal data in logs or responses when a constraint
  violation is provoked on purpose (SC-010); no password in any setting.

## S9 – Production switch and acceptance

- **Run**: the switch steps of `records/cutover-plan.md` in the agreed window: stop the old web app, wait 10 minutes,
  deactivate the new revision, `copy`, `verify`, activate, S4 smoke test, re-point every device on the list, reopen.
  Then S4's flows on production with test records that are later removed through the privacy-rights flow.
- **Expect**: zero regressions (SC-004); verification report archived (SC-002); every listed device on the new
  address; the 7-day acceptance period starts with the old web app and SQL stopped.

## S10 – Hosting decision record

- **Run**: complete `records/hosting-decision.md` with the baseline and projection numbers and the capability
  assessment of [research.md](research.md) R-12; the owner confirms it in writing.
- **Expect**: every item of FR-020 covered, decision "move" confirmed before any new resource is created (SC-007).

## S11 – Container hosting validation (before the rehearsal)

- **Run**: compare the authentication setting with the old web app's (`az webapp auth show`); request `/` and
  `/api/clientes` on both hosts without a session; sign in and create a record; leave an expired combined signing
  session and wait past a cleanup interval; from the signed-in browser console send 201 `fetch('/api/clientes')`
  within 15 minutes; publish one trivial change with the documented procedure and go back to the previous image tag.
- **Expect**: same unauthenticated action and excluded paths as the old host, `/api/clientes` returns 401 without a
  session; `creado_por` equals the signed-in user; the expired session's data is removed on schedule; the 201st
  request returns 429; publish and go-back work without manual one-off steps (FR-023, FR-024, FR-026).

## S12 – Acceptance and retirement

- **Run**: 7 days after the switch, delete the old resources one by one from the retirement list (web app, App Service
  plan, SQL server and database, SQL private endpoint and its DNS record, anything used only by them) and the job
  identity's database administrator entry; never the resource group. Check that the storage account and the new
  resources are intact. Remove the copy tool, the login script and `mssql`; update `DEPLOYMENT.md`, `README.md` and
  `.env.example`; record the actual cost after one full billing period.
- **Expect**: deletion recorded within 7 days of the period's end (SC-009); actual cost compared with the baseline
  (SC-001, FR-014); `main` has no reference to the retired database or web app.

