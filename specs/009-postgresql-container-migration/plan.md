# Implementation Plan: Lower-Cost Database (PostgreSQL) and Container Hosting

**Branch**: `009-postgresql-container-migration` | **Date**: 2026-11-24, revised 2026-12-10 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/009-postgresql-container-migration/spec.md`, including the clarification
session of 2026-12-10 (move to container hosting, new infrastructure built in parallel, storage account kept, default
address, rehearsal on the new infrastructure, 7-day acceptance period).

## Summary

Build a new Azure Container Apps app and an Azure Database for PostgreSQL server next to the current App Service and
Azure SQL, in the same resource group and VNet, reusing the existing storage account. Copy every record with per-row
proof of equality, switch both hosting and database in one rehearsed offline window by moving staff devices to the new
address, keep the old web app and SQL stopped for 7 days as the way back, then delete them from a named list.

**Revision 2026-12-13 (infrastructure as built)**: North Europe instead of Spain Central; the database lives on the
shared server `azu-psql-flex-neu-np-01` (no new server, no job administrator; the owner creates the logins); the shared
registry `azuacrsharedmaxnp01`; the PDFs move to the new storage account `azusaconsentnpneu01` (T097). See
`contracts/runtime-config.md`, "As built", and tasks T095-T098.

Technical approach (details in [research.md](research.md)):

- Swap `mssql` for `pg` in `server/db/pool.js`, keeping the `request().input().query()` surface so the consumer files
  change only in SQL text (R-6). Entra token as the async password (R-4). **Done.**
- Rewrite T-SQL constructs and reproduce the silent SQL Server rules (R-5); one PostgreSQL baseline migration and a new
  runner (R-7). **Done.**
- `copy`/`verify` tool with canonical per-row hashes (R-8). **Done.**
- New: a two-stage container image, Azure Container Registry Basic built with `az acr build`, one Container Apps
  replica with built-in Entra authentication and the existing user-assigned identity (R-12, R-16).
- New: a Container Apps job in the same environment runs migrations, the app login script, `copy` and `verify` inside
  the VNet, so no machine in the network is needed (R-15). A group role `consent_app` keeps grants in migrations.
- Cutover between two separate deployments: stop the old web app, copy, verify, open the new address, re-point
  devices. Rollback is re-pointing the devices and starting the old web app; no redeploy (R-9).
- Cost gate unchanged: the projection (PostgreSQL B1ms plus Container Apps, registry and logs) is compared with today's
  bill before anything is created (R-1, R-2).

## Technical Context

**Language/Version**: JavaScript (ESM), Node.js 22 in the image (`node:22-slim`), 20+ locally; SQL for PostgreSQL 16+

**Primary Dependencies**: Express 4, `pg`, `@azure/identity`, `@azure/storage-blob`, `express-rate-limit`; frontend
React 18 + Vite + Tailwind 4 (unchanged); `mssql` back in `dependencies` only until retirement (the operations job runs
the copy tool from the production image)

**Storage**: Azure Database for PostgreSQL Flexible Server (Burstable B1ms, Entra-only, private access) replacing Azure
SQL Database; the existing storage account (Blob) is kept and reused unchanged

**Testing**: `node --test` unit tests (translator, parsers, copy canonicalisation; no database in CI); `verify` for
data integrity; manual end-to-end flows on the counter device and tablet on the new address (constitution Principle
II); rehearsal of the switch and of the way back on the new infrastructure

**Target Platform**: Azure Container Apps (workload profiles environment, Consumption profile, Spain Central) inside
`azu-vnet-np-01`; App Service is retired after the acceptance period

**Project Type**: Web application (React SPA served by an Express API), now shipped as one container image

**Performance Goals**: page load under 2 s; first request after 8 h idle under 5 s (one replica always on, database
always on); PDF generation unchanged (under 3 s); no frontend bundle change

**Constraints**: planned unavailability ≤ 30 min; no database password in settings; EU data residency; public database
access disabled; consent evidence stored byte-identical; HTTP API unchanged; legal text and `LEGAL_VERSION` untouched;
old resources untouched until retirement; storage account not recreated, moved or copied

**Scale/Scope**: single store, handful of concurrent users, small data set (thousands of rows; largest values are
signature images up to ~5 MB each)

No `NEEDS CLARIFICATION` remains. Open *checks* (not clarifications) are recorded in research.md: current SQL backup
retention, App Service plan SKU and cost, exact Spain Central prices, landing-zone approval for two delegated subnets,
and whether the storage account restricts network access.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design (see the second column).*

Constitution v1.1.0. Principle II still speaks of `localStorage` and the Security section still calls the app a
"single-device prototype"; both are known-stale (see its Sync Impact Report) and are read here by their intent: manual
end-to-end verification, and a mandatory security review for any networked backend.

| Gate | Pre-research | Post-design | Notes |
|---|---|---|---|
| I. Code Quality: no dead code, no unneeded abstraction | PASS with justification | PASS with justification | Call-surface layer justified in Complexity Tracking. New code is limited to a `Dockerfile`, `.dockerignore`, one migration and one ~30-line script. Copy tool, login script and `mssql` are deleted after acceptance |
| I. `LEGAL_VERSION` bump on legal text change | N/A | N/A | `src/lib/legal.js` is not touched (FR-029) |
| II. Manual end-to-end verification of every form flow on real devices | PASS | PASS | quickstart S4 and S9 on the new address |
| II. Consent-blocking guard re-verified | PASS | PASS | quickstart S4 step 2 |
| II. No mocks for persistence | PASS | PASS | Pure-function unit tests; integrity checked against real databases with `verify` |
| III. UX consistency | PASS | PASS | No UI change; only the address changes |
| IV. Performance (2 s load, 3 s PDF, bundle ≤ +10%) | PASS | PASS | Bundle delta 0%; `minReplicas = 1` avoids cold starts (S5) |
| V. Legal & Data Integrity: evidence stored with version, hash, timestamp | PASS | PASS | `verify` proves byte equality of every consent |
| V. No visit without active consent (server-side) | PASS | PASS | Same checks in PostgreSQL SQL; S4 |
| V. ARCO+ (export, suppression, revocation) functional after release | PASS | PASS | S4 step 7, including stored files in the kept storage account |
| V. `autoriza_fotos_redes` never defaults to true | PASS | PASS | Column default stays `false` |
| Security & Compliance: security review gate for networked backend change | PASS (planned) | PASS (planned) | quickstart S8 / research R-13, extended for the registry, job identity, ingress and authentication secret |
| Workflow gates: spec check, build check, browser verification | PASS | PASS | `npm run build` inside the image build; browser verification in S4 |

No unjustified violations; no ERROR.

## Project Structure

### Documentation (this feature)

```text
specs/009-postgresql-container-migration/
├── plan.md                         # This file
├── research.md                     # Phase 0 (decisions R-1 … R-16)
├── data-model.md                   # Phase 1 (type mapping, rules, operational records)
├── quickstart.md                   # Phase 1 (validation scenarios S0 … S12)
├── contracts/
│   ├── db-access.md                # Database access module and SQL dialect rules
│   ├── data-copy-cli.md            # copy / verify tool, run as the operations job
│   └── runtime-config.md           # Environment variables, Azure resources and platform settings
├── checklists/requirements.md      # Spec quality checklist
├── tasks.md                        # Phase 2 (/speckit-tasks)
└── records/                        # Operational records (cost, rehearsal, cutover, security review, hosting
                                    #   decision, retirement); counts, names and dates only
```

### Source Code (repository root)

```text
server/
├── db/
│   ├── pool.js                     # DONE: pg + Entra token, mssql-compatible surface
│   ├── params.js                   # DONE: @name → $n translator and type parsers
│   ├── migrate.js                  # DONE: pg runner
│   ├── migrations/
│   │   ├── 0001_baseline.sql       # DONE (replaces old 0001–0008, kept under git tag pre-postgres)
│   │   └── 0002_rol_aplicacion.sql # NEW: NOLOGIN group role consent_app, table grants, default privileges
│   └── tools/
│       ├── canonical.js            # DONE, temporary
│       ├── copy-from-sqlserver.js  # DONE, temporary
│       └── create-app-login.js     # NEW, temporary: Entra login for the app identity, GRANT consent_app
├── lib/, middleware/, routes/      # DONE (SQL text, error handler)
└── index.js                        # unchanged at runtime (trust proxy, PORT, cleanup timer)

tests/unit/
├── db-params.test.mjs              # DONE
└── copy-canonical.test.mjs         # DONE

Dockerfile, .dockerignore           # NEW: two-stage node:22-slim image
package.json                        # CHANGED: mssql back to dependencies until retirement
.env.example, DEPLOYMENT.md, README.md   # CHANGED: Container Apps, PostgreSQL, operations job, retirement
```

**Structure Decision**: keep the single web-app layout (`server/` plus `src/`); the image packages it as is. Temporary
tools stay under `server/db/tools/` because they reuse the app's connection code and are removed after acceptance.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|---|---|---|
| `pool.js` keeps an `mssql`-style call surface on top of `pg` | 272 `.input()` calls and 14 transactions sit in consent and visit evidence paths; the layer confines the review to SQL text and one unit-tested module | Rewriting every call site is a far larger diff in legal-evidence code during the change where integrity matters most. Marked with a `shortcut:` comment |
| Temporary copy tool, login script and `mssql` in production dependencies | Needed to prove record equality (SC-002), list post-cutover records (FR-018) and create the app login inside the private network | A VM or temporary public access adds cost or exposure; all three are deleted after the acceptance period |
| A second database administrator identity for the operations job | Migrations and the copy must run inside the VNet with an Entra identity | Giving the app identity DDL rights breaks least privilege (R-13); the job identity is removed at retirement |

## Implementation Phases (input for `/speckit-tasks`)

1. **Baseline and decision record** (US3, FR-012/013/020): cost baseline, projection for PostgreSQL plus Container
   Apps, registry and logs; owner's cost gate; decision record confirmed.
2. **Code port** (US1): done; plus `0002_rol_aplicacion.sql`, `create-app-login.js`, `mssql` dependency move.
3. **Image** (US4): `Dockerfile`, `.dockerignore`, build check.
4. **Infrastructure** (US1/US4): subnets, PostgreSQL server, Log Analytics, Container Apps environment, registry,
   identities and roles, container app with authentication, operations job; storage account network check.
5. **Rehearsal** (US2): copy and verify through the job, S4 flows on the new address, restore test, idle test, way-back
   rehearsal, security review; then empty the new database.
6. **Cutover and acceptance** (US2/US4): S9, device re-pointing, 7-day acceptance.
7. **Retirement** (US4): delete the old resources from the named list, remove temporary tools, job identity and
   `mssql`, update documentation, record actual cost after one billing period.

Order constraint: phase 4 starts only after the cost gate (phase 1); the code and image work (2–3) can run before it.

## Requirement Traceability

| Requirement | Where addressed |
|---|---|
| FR-001–FR-007 | research R-4…R-8; data-model; contracts/db-access; quickstart S1–S4 |
| FR-008–FR-011 | research R-4, R-10, R-11, R-15; contracts/runtime-config; quickstart S5, S6 |
| FR-012–FR-014 | research R-1, R-2; data-model §4; quickstart S0, S12 |
| FR-015–FR-019 | research R-9, R-15; contracts/data-copy-cli; quickstart S3, S7, S9, S12 |
| FR-020–FR-026 | research R-12, R-15, R-16; contracts/runtime-config; quickstart S10, S11 |
| FR-027–FR-029 | research R-13; plan Constitution Check; quickstart S8, S12 |
| SC-001…SC-010 | quickstart scenarios S0–S12 as referenced inline |
