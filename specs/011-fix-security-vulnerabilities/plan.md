# Implementation Plan: Fix Open Security Vulnerabilities and Dependabot Alerts

**Branch**: `claude/cranky-spence-09f600` (spec 011) | **Date**: 2026-12-15 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/011-fix-security-vulnerabilities/spec.md`

## Summary

Take the repository from 16 open Dependabot alerts (1 critical, 8 high, 6 medium, 1 low; 6 packages) and 8 `npm audit` findings to 0. A dry run on a scratch copy of the manifest and lockfile showed that two steps are enough: uninstall `mssql` (which removes `tedious`) and refresh the lockfile for the five other vulnerable packages within their existing ranges. `npm audit` then reports `found 0 vulnerabilities`. Removing `mssql` also deletes the finished SQL Server → PostgreSQL migration tool (`server/db/tools/`), its unit test, and the commands in `DEPLOYMENT.md` that run it. The floors in `package.json` are raised so a fresh install cannot fall back to vulnerable versions. On top of that, a read-only review of the server's security-sensitive code (FR-006) runs; any critical or high finding is fixed with the smallest change. No application screen, route or legal text changes.

## Technical Context

**Language/Version**: Node.js ≥ 20 (ESM; CI on 20, local 22.23), React 18 + Vite 6 frontend, Express 4 backend

**Primary Dependencies**: `jspdf` 4.2.1 (brings `dompurify`), `react-router-dom` 7.18 (brings `react-router`), `@azure/storage-blob` 12.32 (brings `fast-xml-parser` via `@azure/core-xml`), `pg` 8, `eslint` 9 (brings `cross-spawn`, `minimatch`); removed: `mssql` 11 (brings `tedious`)

**Storage**: PostgreSQL via `pg` (unchanged); Azure Blob for PDFs (unchanged). SQL Server is no longer read by anything.

**Testing**: `npm test` (`node --test tests/unit/*.test.mjs`, 6 → 5 files), `npm run build`, `npx eslint .`, `npm audit`, the CI dependency-review job, plus manual browser verification (constitution II)

**Target Platform**: Azure Container Apps (Node server serving the built SPA) and its ops job

**Project Type**: Web application (Express API + Vite/React SPA, single `package.json` at the root)

**Performance Goals**: PDF < 3 s; page load < 2 s; bundle growth ≤ 10 % (constitution IV)

**Constraints**: No behavior change; `src/lib/legal.js` / `LEGAL_VERSION` untouched; `postinstall` runs `vite build`; CI dependency review blocks high/critical runtime findings

**Scale/Scope**: `package.json`, `package-lock.json`, 3 deleted files, 1 doc edit, optional CI allow-list tidy, plus whatever the FR-006 review forces

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status | Notes |
| --- | --- | --- |
| I. Code Quality | ✅ Pass | Removes a dependency and dead migration code; adds nothing. |
| II. Testing Standards | ✅ Pass | Three form flows, consent guard, PDF on the counter device, remote signing, rate limiting, CRM sync and ARCO+ re-verified (quickstart). The deleted unit test covered only the deleted tool. |
| III. UX Consistency | ✅ Pass | No UI change. `react-router` moves only within 7.18.x. |
| IV. Performance | ✅ Pass | Bundle size and PDF time measured before and after. |
| V. Legal & Data Integrity | ✅ Pass | `legal.js` untouched; consent guard and ARCO+ re-verified. |
| Security & Compliance | ✅ Pass | Removes known vulnerabilities and a dormant database credential path; the FR-006 review is the security gate the constitution asks for in a networked backend. |

**Post-design re-check**: still passes. Phase 1 adds no data-model, API or UI change.

## Project Structure

### Documentation (this feature)

```text
specs/011-fix-security-vulnerabilities/
├── plan.md              # This file
├── research.md          # Phase 0: per-package decisions, dry-run result, review scope
├── data-model.md        # Phase 1: alert inventory and target versions
├── quickstart.md        # Phase 1: verification runbook
├── contracts/
│   └── unchanged-interfaces.md   # Phase 1: behavior that must not change
├── checklists/
│   └── requirements.md
└── tasks.md             # Phase 2 (/speckit-tasks) - not created here
```

### Source Code (repository root)

```text
package.json                         # drop mssql; raise react-router-dom floor; raise overrides.minimatch floor
package-lock.json                    # regenerated: the carrier of the 5 transitive fixes
server/db/tools/copy-from-sqlserver.js   # deleted
server/db/tools/canonical.js             # deleted
tests/unit/copy-canonical.test.mjs       # deleted
DEPLOYMENT.md                        # remove the commands that run the tool (§ SQL login check, § 5.10)
.github/workflows/ci.yml             # optional: drop the stale GHSA-g3hv-75wg-m249 allow-list entry
server/                              # only if the FR-006 review finds a critical/high issue
```

**Structure Decision**: The existing single-package layout stays. Work is confined to the manifest, the lockfile, the dead migration tool, its doc, and any fix forced by the review.

## Complexity Tracking

No constitution violations. Nothing is added.
