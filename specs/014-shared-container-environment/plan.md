# Implementation Plan: Move the Consent App to the Shared Hosting Environment

**Branch**: `claude/bold-williams-41abe1` (spec `014-shared-container-environment`) | **Date**: 2026-12-26 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/014-shared-container-environment/spec.md`

## Summary

Add one Bicep template that places a second copy of the app and the operations job in the existing shared
environment. Bicep is used because it gives a real `what-if` preview (R-01). The app is deployed private first and
made public only when its sign-in rules are in force (R-04). The `desplegar` job reads its target names from repository
secrets, so releases stay on the old app until the owner changes two of them (R-05). `DEPLOYMENT.md` stops creating
the environment and subnet, and gains the switch steps. No application code changes.

## Technical Context

**Language/Version**: Bicep (CLI 0.49), Bash, GitHub Actions YAML; the app stays on its current image

**Primary Dependencies**: Azure CLI with the `containerapp` extension. No npm change

**Storage**: Existing PostgreSQL database and blob container, both shared by the old and new apps. No schema change

**Testing**: [quickstart.md](quickstart.md) V1-V9; `npm test` and Super-linter stay green

**Target Platform**: Azure Container Apps, Consumption, existing shared environment in the same VNet

**Project Type**: Web application (Express + React); hosting and delivery only

**Performance Goals**: no interruption before the switch (SC-003); switch at most 5 min if the certificate is issued first (SC-004)

**Constraints**: public repository, so no new real names in versioned files (FR-015); no secret read or shown (FR-014);
preview and approval before each deployment (FR-005); nothing old deleted (FR-012)

**Scale/Scope**: one new template, one workflow job edited, one runbook section edited

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle / Gate | Status | Notes |
|---|---|---|
| I. Code Quality | PASS | One template, no modules or scripts; the preview requirement is its concrete reason |
| II. Testing Standards | Planned | The three form flows and the consent guard are exercised on the new app (V6). PDF and signature on the counter device are checked before the switch |
| III. UX Consistency | N/A | No UI change |
| IV. Performance | PASS | Same image, resources and region; page load is checked in V6 |
| V. Legal & Data Integrity | PASS | `legal.js` untouched. The test client is labelled and removed with the app's own suppression function (V8) |
| Security & Compliance | PASS | Private until sign-in is active; secrets stay as references. The PR gets a security review because it adds a production entry point |
| Gate 3 Legal integrity | N/A | `src/lib/legal.js` unchanged |
| Gate 4 Browser verification | Planned | V6 |
| Gate 5 Build check | PASS | Bundle unchanged |

**Conflict to manage**: exercising all three forms needs an *accepted* consent, which creates a CRM contact, and FR-008
allows none to remain. The owner therefore names a CRM test contact before V6 starts, or agrees to remove the created one
afterwards. Without either, V6 does not start.

**Post-design re-check**: PASS; no Complexity Tracking entries.

## Project Structure

### Documentation (this feature)

```text
specs/014-shared-container-environment/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── deployment-template.md
│   ├── release-target.md
│   └── domain-switch.md
└── tasks.md
```

### Source Code (repository root)

```text
infra/
└── consent-app.bicep            # new: app, job and sign-in rules in an existing environment
.github/workflows/ci.yml         # desplegar: names from repository secrets, plus a guard step
DEPLOYMENT.md                    # section 5: shared environment, release target, switch, removal
local/                           # already ignored by git: real names and parameter values
├── names.env
└── consent-app.bicepparam
```

**Structure Decision**: The template sits in `infra/`. Real values live in `local/`, which `.gitignore` already covers.
It is not backed up by git and goes with the worktree, so it is copied outside as soon as it exists; every value can also be read again from Azure.

## Order of work

1. Template, workflow and runbook edits, checked locally.
2. Preview → owner approval → private deployment with sign-in → owner approval → public (V1-V4). Merges are paused from
   here until verification ends.
3. Verification and cleanup (V5-V8).
4. Set the repository secrets to the **old** names, then merge. That release proves the new pipeline (V9).
5. Hand over the switch steps and removal list. The owner runs them.

The secrets must exist before the merge, or the guard stops that release.
