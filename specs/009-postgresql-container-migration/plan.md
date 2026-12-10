# Implementation Plan: Lower-Cost Database (PostgreSQL) and Hosting Evaluation

**Branch**: `009-postgresql-container-migration` | **Date**: 2026-11-24 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/009-postgresql-container-migration/spec.md`

## Summary

Replace Azure SQL Database with Azure Database for PostgreSQL (Flexible Server, Burstable, Spain Central) behind an unchanged HTTP API, copy every record with per-row proof of equality, cut over offline in a rehearsed window with a tested way back, and — separately and only if the owner approves a written decision — move the web tier from App Service to Container Apps.

Technical approach (details in [research.md](research.md)):

- Swap `mssql` for `pg` in `server/db/pool.js`, keeping the `request().input().query()` surface so the 12 consumer files change only in SQL text (R-6). Entra token as the async password (R-4).
- Rewrite T-SQL constructs (`MERGE`, `OPENJSON`, `TOP`, `DATEADD`, `SYSUTCDATETIME`, `OUTPUT`, `DELETE … JOIN`, `dbo.`) and reproduce the silent SQL Server rules: case-insensitive client identity, numbers as numbers, dates as plain strings, JSON stored as text (R-5).
- One consolidated PostgreSQL baseline migration and a rewritten runner (R-7).
- A one-off `copy`/`verify` tool using canonical per-row hashes (R-8), a rehearsed offline cutover and rollback by redeploying a tagged release (R-9).
- Decouple hosting: provisional recommendation is to stay on App Service now; the decision record decides, and the container design is ready if "move" is approved (R-12).
- Cost gate: the PostgreSQL projection is compared with today's bill **and** with the cheapest Azure SQL tier before cutover (R-1, R-2).

## Technical Context

**Language/Version**: JavaScript (ESM), Node.js 20+ (production on Node 22); SQL for PostgreSQL 16+

**Primary Dependencies**: Express 4, `pg` (new), `@azure/identity`, `@azure/storage-blob`, `express-rate-limit`; frontend React 18 + Vite + Tailwind 4 (unchanged); `mssql` removed from runtime (kept as a devDependency only until the acceptance period ends, then deleted)

**Storage**: Azure Database for PostgreSQL Flexible Server (Burstable B1ms, PG 16+, Entra-only, private access) replacing Azure SQL Database; Azure Blob Storage unchanged

**Testing**: `node --test` unit tests (new pure test for the placeholder translator and type parsers; no database needed in CI); copy tool `verify` for data integrity; manual end-to-end flows on the counter device and tablet (constitution Principle II); rollback and restore rehearsals

**Target Platform**: Azure App Service Linux (default); Azure Container Apps only if approved (US4)

**Project Type**: Web application (React SPA served by an Express API)

**Performance Goals**: page load under 2 s; first request after 8 h idle under 5 s; PDF generation unchanged (under 3 s); no frontend bundle change

**Constraints**: planned unavailability ≤ 30 min; no database password in settings; EU data residency; public database access disabled; consent evidence stored byte-identical; HTTP API unchanged; legal text and `LEGAL_VERSION` untouched

**Scale/Scope**: single store, handful of concurrent users, small data set (thousands of rows; largest values are signature images up to ~5 MB each)

No `NEEDS CLARIFICATION` remains. Open *checks* (not clarifications) are recorded in research.md: current SQL backup retention, App Service plan SKU, exact Spain Central prices, landing-zone approval for a delegated subnet.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design (see the second column).*

Constitution v1.1.0. Principle II still speaks of `localStorage` and the Security section still calls the app a "single-device prototype"; both are known-stale (see its Sync Impact Report) and are read here by their intent: manual end-to-end verification, and a mandatory security review for any networked backend.

| Gate | Pre-research | Post-design | Notes |
|---|---|---|---|
| I. Code Quality: no dead code, no unneeded abstraction | PASS with justification | PASS with justification | The call-surface compatibility layer is an abstraction; justified in Complexity Tracking. The copy tool, `mssql` and old migrations are deleted after acceptance (task), so `main` ends without dead code |
| I. `LEGAL_VERSION` bump on legal text change | N/A | N/A | `src/lib/legal.js` is not touched (FR-029) |
| II. Manual end-to-end verification of every form flow on real devices | PASS | PASS | quickstart S4 and S9 |
| II. Consent-blocking guard re-verified | PASS | PASS | quickstart S4 step 2, enforced server-side in `visitas.js` and `registrosCombinados.js`; SQL text changes only |
| II. No mocks for persistence | PASS | PASS | The translator test is a pure function; integrity is checked against real databases with `verify` |
| III. UX consistency | PASS | PASS | No UI change; Europe/Madrid display unchanged because instants are preserved |
| IV. Performance (2 s load, 3 s PDF, bundle ≤ +10%) | PASS | PASS | Backend-only; bundle delta 0%; quickstart S5 measures idle behaviour |
| V. Legal & Data Integrity: evidence stored with version, hash, timestamp | PASS | PASS | Text columns stay `text`; `verify` proves byte equality of every consent |
| V. No visit without active consent (server-side) | PASS | PASS | Same checks re-expressed in PostgreSQL SQL; tested in S4 |
| V. ARCO+ (export, suppression, revocation) functional after release | PASS | PASS | `DELETE … USING` rewrite covered in S4 step 7 |
| V. `autoriza_fotos_redes` never defaults to true | PASS | PASS | Column default stays `false` |
| Security & Compliance: security review gate for networked backend change | PASS (planned) | PASS (planned) | quickstart S8 / research R-13, including the `errorHandler` leak fix |
| Workflow gates: spec check, build check, browser verification | PASS | PASS | `npm run build` unchanged; browser verification in S4 |

No unjustified violations; no ERROR.

## Project Structure

### Documentation (this feature)

```text
specs/009-postgresql-container-migration/
├── plan.md                         # This file
├── research.md                     # Phase 0 (decisions R-1 … R-14)
├── data-model.md                   # Phase 1 (type mapping, rules, operational records)
├── quickstart.md                   # Phase 1 (validation scenarios S0 … S12)
├── contracts/
│   ├── db-access.md                # Database access module and SQL dialect rules
│   ├── data-copy-cli.md            # copy / verify tool
│   └── runtime-config.md           # Environment variables and platform settings
├── checklists/requirements.md      # Spec quality checklist
├── tasks.md                        # Phase 2 (/speckit-tasks)
└── records/                        # Operational records written during the work (cost baseline and
                                    #   projection, rehearsal report, cutover plan, security review,
                                    #   hosting decision, retirement); counts, names and dates only
```

### Source Code (repository root)

```text
server/
├── db/
│   ├── pool.js                     # CHANGED: pg + Entra token, mssql-compatible surface, type parsers
│   ├── migrate.js                  # CHANGED: pg runner, no GO splitting
│   ├── migrations/
│   │   ├── 0001_baseline.sql       # NEW (replaces old 0001–0008, kept under git tag pre-postgres)
│   └── tools/
│       └── copy-from-sqlserver.js  # NEW, temporary (deleted after acceptance)
├── lib/                            # CHANGED (SQL text only): registros.js, visitasDetalle.js, siweb360.js
├── middleware/
│   └── errorHandler.js             # CHANGED: no database detail in responses or logs
├── routes/                         # CHANGED (SQL text only): clientes, mascotas, consentimientos, visitas,
│                                   #   tratamientos, firma, registrosCombinados, siweb360
└── index.js                        # CHANGED: wording of comments only; cleanup timer kept

tests/unit/
└── db-params.test.mjs              # NEW: placeholder translator and type parsers

package.json                        # CHANGED: add pg; mssql → devDependencies, removed after acceptance
.env.example, DEPLOYMENT.md, README.md   # CHANGED: new database and (if applicable) hosting
Dockerfile, .dockerignore           # NEW only if the hosting decision is "move" (US4)
```

**Structure Decision**: keep the existing single web-app layout (`server/` Express API plus `src/` SPA). No new top-level directories. The migration tool lives under `server/db/tools/` because it reuses the app's `pg` connection code, and is removed afterwards.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|---|---|---|
| `pool.js` keeps an `mssql`-style call surface (`request().input().query()`, inert `sql.*` tokens, `Transaction`) on top of `pg` | 272 `.input()` calls and 14 transaction uses sit in consent and visit evidence paths; the layer confines this migration's review to SQL text and one ~60-line module that is unit-tested | Rewriting every call site to `pool.query(text, values)` gives a cleaner end state but a far larger diff in legal-evidence code, raising regression risk during the one change where data integrity matters most. The layer carries a `shortcut:` comment and can be removed when routes are next touched |
| Temporary `copy-from-sqlserver.js` and `mssql` devDependency | Needed to prove record equality (SC-002) and to produce the post-cutover list (FR-018) | Manual export/import offers no per-row proof; the tool and the dependency are deleted after the acceptance period so no dead code stays on `main` |

## Implementation Phases (input for `/speckit-tasks`)

1. **Baseline and decisions** (US3 start, FR-012/013/020): cost baseline and projections, cost gate with the owner, hosting decision record in parallel.
2. **Code port** (US1): `pool.js`, type parsers, translator test, SQL rewrites per file, `errorHandler`, `0001_baseline.sql`, `migrate.js`; verify locally (S1, S2).
3. **Data tooling** (US1/US2): `copy` and `verify`, `--since` listing.
4. **Infrastructure** (US1/US2): PostgreSQL server (private access, Entra-only, backups), application role with least privilege, rehearsal environment.
5. **Rehearsal** (US2): S3–S7, security review (S8), record measurements.
6. **Cutover and acceptance** (US2): S9, acceptance period, S12 cleanup (retire old SQL, delete tool and `mssql`, update docs, record actual cost).
7. **Container hosting** (US4, conditional on an approved decision): Dockerfile, environment inside the VNet, authentication, identities, rollout and retirement of the old hosting (S11).

Order constraint: phases 2–3 can proceed in parallel with the hosting decision; phase 7 starts only after phase 6's acceptance (one infrastructure change at a time).

## Requirement Traceability

| Requirement | Where addressed |
|---|---|
| FR-001–FR-007 | research R-4…R-8; data-model; contracts/db-access; quickstart S1–S4 |
| FR-008–FR-011 | research R-4, R-10, R-11; contracts/runtime-config; quickstart S5, S6 |
| FR-012–FR-014 | research R-1, R-2; data-model §4; quickstart S0, S12 |
| FR-015–FR-019 | research R-9; contracts/data-copy-cli; quickstart S7, S9, S12 |
| FR-020–FR-026 | research R-12; contracts/runtime-config; quickstart S10, S11 |
| FR-027–FR-029 | research R-13; plan Constitution Check; quickstart S8, S12 |
| SC-001…SC-010 | quickstart scenarios S0–S12 as referenced inline |
