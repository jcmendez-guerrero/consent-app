# Quickstart: Validating the PostgreSQL Migration

**Feature**: 009-postgresql-container-migration | Each scenario states its prerequisite, what to run, and the expected outcome. References: [data-model.md](data-model.md), [contracts/db-access.md](contracts/db-access.md), [contracts/data-copy-cli.md](contracts/data-copy-cli.md), [contracts/runtime-config.md](contracts/runtime-config.md).

## S0 – Baseline and cost gate (before any change)

- **Prerequisite**: read access to Azure Cost Management and the resources in `DEPLOYMENT.md`.
- **Run**: record the cost baseline per [data-model.md](data-model.md) §4 for the last full billing month; compute the projections (PostgreSQL B1ms, cheapest Azure SQL tier, App Service, Container Apps with registry) in the Azure pricing calculator.
- **Expect**: a written baseline and projection the owner approves or rejects (FR-012, FR-013). If PostgreSQL is not cheaper, the owner decides whether to continue.

## S1 – Local build on PostgreSQL

- **Prerequisite**: a local PostgreSQL 16+ (for example in a container), `PG_AUTH_MODE=password` against `localhost`.
- **Run**: `npm install`, `npm run db:migrate`, `npm test`, `npm run build`, `npm start`.
- **Expect**: migrations apply on an empty database and are recorded; re-running reports them as already applied; unit tests (including the placeholder translator) pass; the server starts and the periodic cleanup logs no error.

## S2 – Dialect and rule checks on the local database

- **Run** (through the UI or API on the local build): create a client with national ID `x1234567a` then another with `X1234567A`; create two pets with the same name and different microchips; create a visit with two handling surcharges; send invalid JSON in a JSON field.
- **Expect**: the second client is treated as the same client (upsert), not a duplicate row; two distinct pets are kept; the second handling surcharge is rejected; invalid JSON is rejected; prices come back as numbers (`12.5`), dates as `YYYY-MM-DD`.

## S3 – Rehearsal: copy and verify on a copy of production

- **Prerequisite**: a rehearsal PostgreSQL server (same configuration as production), a recent copy of the SQL database (or a read-only login on production), the empty rehearsal schema created with `npm run db:migrate`.
- **Run**: `copy`, then `verify` ([contracts/data-copy-cli.md](contracts/data-copy-cli.md)); time each step.
- **Expect**: `copy` exits 0; `verify` exits 0 with every table `OK`, identical counts and zero mismatching ids (SC-002); total copy time recorded.

## S4 – End-to-end flows on the rehearsal app (real counter device and tablet)

Point a rehearsal deployment at the rehearsal database and exercise, as in constitution Principle II:

1. Consent for a new client and pet; consent PDF; signature capture on the tablet.
2. Intake (Ficha de Ingreso) with the consent guard: a pet without active consent cannot be admitted.
3. Delivery (Ficha de Entrega) with the late-pickup surcharge shown inline.
4. Combined consent-and-intake with one signature on the store device.
5. Visit charges and contacts; paper consent upload to storage.
6. Contact lookup against the external CRM (if configured).
7. Privacy rights: export JSON, revoke a consent, full suppression of a test client (and its stored files).
8. Open an old consent signed before the copy: signature, date, legal version and fingerprint equal the originals.

**Expect**: every flow behaves as on production today; no error shown to staff contains personal data; page load under 2 s (SC-004, SC-005).

## S5 – Idle behaviour

- **Run**: leave the rehearsal app and database idle for at least 8 hours, then open the app.
- **Expect**: first response under 5 seconds (SC-005); no wake-up delay from the database.

## S6 – Backup restore

- **Run**: restore the rehearsal server to a new server at a point within the last 24 hours; run the counts part of `verify` against the restored server.
- **Expect**: restore succeeds; counts match the source at that time (SC-008, FR-010).

## S7 – Cutover rehearsal and rollback rehearsal

- **Run**: follow the cutover plan end to end on the rehearsal environment: announce, stop writes, cancel open signing sessions, `copy`, `verify`, deploy the PostgreSQL build, smoke test, reopen. Then rehearse the way back: redeploy the `pre-postgres` release against the old database and run `verify --since <cutover instant>` to list records created after the cutover.
- **Expect**: measured unavailability ≤ 30 minutes (SC-003); rollback restores service ≤ 30 minutes with the post-cutover list produced (SC-006); no half-signed record remains.

## S8 – Security review checklist (before production)

- **Run**: walk the checklist of [research.md](research.md) R-13.
- **Expect**: no public database endpoint; Entra-only authentication with a least-privilege role; no personal data in logs or responses when a constraint violation is provoked on purpose (SC-010); no password in any setting.

## S9 – Production cutover and acceptance

- **Run**: S7's procedure on production in the agreed window; then S4's flows on production with test records that are later removed through the privacy-rights flow.
- **Expect**: zero regressions (SC-004); verification report archived (SC-002); acceptance period starts.

## S10 – Hosting decision record (parallel to S1–S9)

- **Run**: complete the comparison of [research.md](research.md) R-12 with the baseline numbers; the owner approves or rejects the recommendation in writing.
- **Expect**: one recommendation covering every criterion in FR-020 (SC-007). If "stay", stop here for hosting.

## S11 – Container hosting validation (only if the decision is "move")

- **Run**: deploy the image to a non-production Container Apps environment inside the VNet; request `/` and `/api/clientes` without a session; sign in and create a record; wait past a cleanup interval with an expired combined signing session; publish one trivial change with the documented procedure and switch back to the previous revision.
- **Expect**: unauthenticated requests rejected; `creado_por` equals the signed-in user; the expired session's data is removed on schedule; update and revision rollback work without manual one-off steps (FR-023..FR-026).

## S12 – Acceptance and retirement

- **Run**: after the agreed period, delete the old SQL database and private endpoint (and the old hosting if moved), remove the copy tool and the `mssql` dependency, update `DEPLOYMENT.md`, `README.md` and `.env.example`; record the actual cost after one full billing period.
- **Expect**: deletion recorded within 7 days of the period's end (SC-009); actual cost compared with the baseline (SC-001, FR-014); `main` has no reference to the retired database.
