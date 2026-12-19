# Implementation Plan: Automatic Deployment to Azure on Merge to Main

**Branch**: `claude/strange-golick-3986bd` (spec `012-auto-deploy-azure`) | **Date**: 2026-12-17 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/012-auto-deploy-azure/spec.md`

## Summary

Automate the manual release of `DEPLOYMENT.md` 5.11. A new `desplegar` job in the existing
`.github/workflows/ci.yml` runs only on pushes to `main`, after `pruebas` and `linting` pass. It logs in to Azure with
GitHub OIDC (no stored secrets) as a new identity with narrow roles, builds `consent-app:<short sha>` with
`az acr build`, runs `server/db/migrate.js` through the existing operations job and waits for it, updates the
container app, checks the new revision is healthy and the app answers 401 without a session, and rolls back to the
previous image if not. The workflow's concurrency stops cancelling `main` runs. `DEPLOYMENT.md` gains the one-time
setup and the automatic flow; the manual steps stay as fallback. No application code changes.

## Technical Context

**Language/Version**: GitHub Actions YAML; Bash on `ubuntu-latest`; Azure CLI (preinstalled on the runner)

**Primary Dependencies**: `actions/checkout` (already pinned), `azure/login` (new, pinned by SHA). No npm change

**Storage**: N/A (migrations run by the existing job against PostgreSQL `consent`; pipeline has no direct data access, R-03)

**Testing**: [quickstart.md](quickstart.md) V1-V8 on GitHub and Azure; existing `npm test` and Super-linter must
stay green (Super-linter also lints the workflow: actionlint, shellcheck on `run:` blocks)

**Target Platform**: Azure Container Apps `azu-ca-consent-np-01`, job `azu-caj-consent-ops-np-01`, registry
`azuacrsharedmaxnp01` (North Europe, spec 009)

**Project Type**: Web application (Express + React), delivery pipeline only

**Performance Goals**: merge to live ≤ 15 min in the typical case (SC-002); old revision serves throughout, failed release reverted ≤ 10 min after the update (SC-004)

**Constraints**: no long-lived credentials (FR-008); deploy identity limited to registry, app and job (FR-009); one
deploy at a time without cancelling (FR-010); no secret values in logs (FR-013)

**Scale/Scope**: one workflow file (~80 added lines), one doc section, one-time Azure setup by the owner

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle / Gate | Status | Notes |
|---|---|---|
| I. Code Quality | PASS | One job added to the existing workflow; no helper scripts, no abstractions; comments only for non-obvious why |
| II. Testing Standards | PASS | Automation does not replace browser checks: quickstart V3 requires the three form flows on the counter device after the first automated release; the deploy only gates on existing tests |
| III. UX Consistency | N/A | No UI change |
| IV. Performance | N/A | Same image and build as today; no bundle change |
| V. Legal & Data Integrity | PASS | No change to legal text, consent records or ARCO+; migrations are the same additive ones, run by the same job |
| Security & Compliance | PASS | Keyless OIDC, scoped roles, no direct data-plane role (R-03 limit), no secrets in logs. The constitution's "security review gate before deployment" is respected: branch protection + PR review on `main` remain the gate, and the pipeline adds a new production credential path, so the PR for this feature gets a security review (`/security-review`) |
| Gate 1 Spec check | Planned | quickstart V1-V8 |
| Gate 3 Legal integrity | N/A | `src/lib/legal.js` untouched |
| Gate 4 Browser verification | Planned | V3 |
| Gate 5 Build check | PASS | Build happens inside the image, unchanged |

**Post-design re-check**: still PASS; no Complexity Tracking entries.

## Project Structure

### Documentation (this feature)

```text
specs/012-auto-deploy-azure/
├── plan.md              # This file
├── research.md          # R-01..R-09
├── data-model.md        # Release states, deploy identity, repository variables
├── quickstart.md        # V1-V8 validation
├── contracts/
│   └── deploy-job.md    # Trigger, inputs, permissions, steps and failure behaviour
├── checklists/
│   └── requirements.md
└── tasks.md             # /speckit-tasks
```

### Source Code (repository root)

```text
.github/workflows/ci.yml   # + job `desplegar`; workflow cancel-in-progress only for pull requests
DEPLOYMENT.md              # + section 5.14 "Publicación automática" (one-time setup, how it works, fallback);
                           #   5.11 points to it; header note rewritten: cutover done, sections 1-3 legacy
```

**Structure Decision**: Extend the existing single workflow and deployment guide. No new workflow file, script or
application code ([research.md](research.md) R-01).

## Design Notes

- **Job shape** (contract: [contracts/deploy-job.md](contracts/deploy-job.md)): `needs: [pruebas, linting]`;
  `if: github.event_name == 'push' && github.ref == 'refs/heads/main'`; `permissions: contents: read, id-token: write`;
  one run at a time through the workflow-level `concurrency` (no cancel on `main`); `timeout-minutes: 45` (build + migration ≤15 + check ≤5 + rollback ≤5, with margin).
- **Steps**: checkout (`persist-credentials: false`) → `azure/login` with the three `vars.AZURE_*` → build → migrate
  and wait → record previous image and update → check (revision healthy with new image, `/api/clientes` → 401) →
  rollback (`if: (failure() || cancelled()) && steps.actualizar.outputs.previa != ''`: whenever the update was
  attempted and the run did not succeed, including a failed update, a timeout or a manual cancel) → summary (`if: always()`).
- **Names** live once in the job's `env`, copied from `DEPLOYMENT.md` 5.1.
- **Waiting**: plain Bash loops with `sleep 10` and a deadline; no extra action.
- **Logs**: every `az` call uses `--query ... -o tsv` or `-o none`.

## Rollout

1. Owner does the one-time setup (quickstart V1) before merging this feature's PR.
2. The merge of this feature's PR is itself the first automated release (V3); watch it.
3. If the first run fails before the update, production is untouched; fix and re-run. The manual 5.11 flow remains.

## Complexity Tracking

No violations.
