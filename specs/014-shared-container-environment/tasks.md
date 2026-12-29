# Tasks: Move the Consent App to the Shared Hosting Environment

**Input**: Design documents from `/specs/014-shared-container-environment/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md),
[contracts/](contracts/), [quickstart.md](quickstart.md)

**Tests**: No automated tests were requested. Checks V1-V9 of `quickstart.md` appear as tasks.

**Rules for every task**: run `az` with the CLI profile of the app's tenant; list secrets by name only; write no new real
name in versioned files; delete nothing old. **OWNER** marks a point that needs the owner's explicit approval or action.

## Format: `[ID] [P?] [Story] Description`

## Phase 1: Setup

- [X] T001 Create `local/names.env` (ignored by git) with the real names of the old and new app and job, resource groups, registry, both environments, storage, Key Vault, domain and sign-in registration; confirm with `git check-ignore local/names.env` and copy `local/` to a folder outside the worktree chosen by the **OWNER**

---

## Phase 2: Foundational

**Purpose**: The template and its values. Blocks User Story 1 only.

- [X] T002 Write `infra/consent-app.bicep` as defined in `specs/014-shared-container-environment/contracts/deployment-template.md`: app, `authConfigs/current` and job, internal ingress by default, no real names
- [X] T003 **OWNER** pauses merges to `main` until T015 ends. Create `local/consent-app.bicepparam` from the live old app and job (R-03): settings, image, identities, resources and scale; `authClientSecret` through `readEnvironmentVariable('AUTH_CLIENT_SECRET')`; stop if any plain setting looks like a secret; refresh the outside copy of `local/`
- [X] T004 Compile `infra/consent-app.bicep` with `az bicep build --stdout` and fix every warning

**Checkpoint**: the template compiles and holds no real names.

---

## Phase 3: User Story 1 - The app runs in the shared environment, unchanged (P1) 🎯 MVP

**Goal**: A verified copy of the app and job in the shared environment, with the public address untouched.

**Independent Test**: Quickstart V1-V8.

- [X] T005 [US1] V1: run `az deployment group what-if` with `infra/consent-app.bicep`, `local/consent-app.bicepparam` and a dummy sign-in secret; expect 3 creations, 0 changes, 0 deletions
- [X] T006 [US1] **OWNER**: show the T005 preview and get approval for the private deployment, the new sign-in secret and the new callback address
- [X] T007 [US1] Register the new app's callback address, keeping all existing ones; create its sign-in secret straight into `AUTH_CLIENT_SECRET`, deploy `infra/consent-app.bicep` in the same shell and unset the variable; note the secret's expiry date; check that the public address still gives 401 on `/api/clientes`
- [X] T008 [US1] V2 and V3 (first part): check that the app is healthy and not reachable from the internet, and that its sign-in rules equal the old app's, as listed in `specs/014-shared-container-environment/quickstart.md`
- [X] T009 [US1] **OWNER**: show the current ingress settings and the exact `az containerapp ingress update --type external` command from `specs/014-shared-container-environment/contracts/deployment-template.md`, and get approval
- [X] T010 [US1] Run the approved ingress command, not `infra/consent-app.bicep` again; check that only the ingress type changed, the sign-in secret is still listed by name, `/` redirects to sign-in and `/api/clientes` gives 401 on both the new and the public address (V3, second part)
- [X] T011 [US1] V4: confirm that old and new app have the same image (if not, set the new app and job to the old app's image), then compare both apps and jobs with a normalized diff, secrets by name only; accept only the differences in `specs/014-shared-container-environment/data-model.md`
- [X] T012 [US1] V5, **OWNER** signs in: create the labelled client with the terms rejected, reload it, read it from the old app too and check that no CRM contact was created
- [X] T013 [US1] V7: from inside the new app, with `server/lib/blobClient.js`, write a labelled test file, read it back, compare SHA-256 and delete it; this confirms the private storage route (FR-006). Uploading through the app's own form is part of T014, because "Subir en papel" needs an accepted consent
- [X] T014 [US1] V6, **OWNER** on the counter device: before starting, name the CRM test contact to use or agree to remove the created one; then run the three form flows, upload a small PDF to the accepted consent, consent guard, PDF and signature on the new app and check that the first page load takes under 2 s, as in `specs/014-shared-container-environment/quickstart.md`
  - 2026-12-29: the owner reports the whole flow worked with a real customer. The app shows 66 successful responses that day and no server errors; page load time was not measured. That customer is real: do not delete their records
- [ ] T015 [US1] V8: with no release in progress, start the new job with `server/db/migrate.js`, expect `Succeeded` and nothing applied; delete the test clients in the app and check that no records, documents or CRM contacts remain and that the new app still gives 401; the merge of T025 can go ahead
  - 2026-12-26: the job part is done (`Succeeded` in 24 s, both migrations already applied, nothing changed). Only the test client created on 2026-12-26 is left to delete

**Checkpoint**: the new app is verified.

---

## Phase 4: User Story 2 - The owner moves the public address when they choose (P2)

**Goal**: Exact switch instructions, handed over but not run.

**Independent Test**: Every record has type, name, current and new value; every step has a check and a way back.

- [X] T016 [US2] Add the switch, way back and removal list to section 5 of `DEPLOYMENT.md`, with placeholders, from `specs/014-shared-container-environment/contracts/domain-switch.md`
- [X] T017 [US2] Write `local/domain-switch.md` with the real names, exact DNS values and full commands; check the current records, TTL and CAA with `dig`, and each command's options with `--help`, without running any step

**Checkpoint**: the owner can run the switch without further help. DNS is unchanged.

---

## Phase 5: User Story 3 - Releases follow the live app (P3)

**Goal**: The release target is configuration, not code.

**Independent Test**: Quickstart V9, plus the guard run with an empty variable.

- [X] T018 [US3] In `.github/workflows/ci.yml`, read `RG`, `ACR`, `APP` and `JOB` from `secrets.DEPLOY_*` and add the guard as the first step of `desplegar`, as defined in `specs/014-shared-container-environment/contracts/release-target.md`
- [X] T019 [US3] Run the guard's script from `.github/workflows/ci.yml` locally with all values set and with one empty; expect success, and failure naming the empty one without printing any value
- [X] T020 [P] [US3] Update the inputs in `specs/012-auto-deploy-azure/contracts/deploy-job.md` to refer to the four `DEPLOY_*` secrets
- [X] T021 [US3] **OWNER**: approve creating `DEPLOY_RG`, `DEPLOY_ACR`, `DEPLOY_APP` and `DEPLOY_JOB` as repository secrets with the **old** names; create them and check that all four are listed before merging `.github/workflows/ci.yml`

---

## Phase 6: Polish & Cross-Cutting Concerns

- [X] T022 Update section 5 of `DEPLOYMENT.md`: deploy with `infra/consent-app.bicep` into the existing environment; remove the commands that create the environment and subnet (5.1, 5.2, 5.6, 5.8); correct the release identity and its roles (5.14); document the release target
- [X] T023 Run `npm test`, search the diff for real names, identifiers and addresses that are new to the repository, and run `/security-review` on the branch
- [X] T024 **OWNER**: approve the commit and pull request with `infra/consent-app.bicep`, `.github/workflows/ci.yml`, `DEPLOYMENT.md` and `specs/`; check that Super-linter passes
- [X] T025 V9, after the **OWNER** merges: the release from `.github/workflows/ci.yml` updates the new app and job, and the new app gives 401 without a session
  - 2026-12-29: release `ded34d0` succeeded; the app and the job both run it, the migration job ended in `Succeeded` and the app gives 401 on both addresses
- [ ] T026 Final report (FR-016): what changed, what could not be verified, and `local/domain-switch.md`; remind the owner to keep a copy of `local/`

---

## Dependencies & Execution Order

- T001 → T002-T004 → T005-T015, in order. T005, T006, T009 and T010 are gates: nothing is deployed without approval.
- **US2**: T016 can start at any time; T017 needs T001 and the new app's address (T010).
- **US3**: T018-T021 do not depend on US1. T021 must be done before the merge.
- T022 follows T016 because both edit `DEPLOYMENT.md`. T023-T026 come last, in order.
- The switch itself is not a task here. The owner changed the CNAME and removed the old deployment on 2026-12-26; binding
  the domain is described in `DEPLOYMENT.md` 5.15.

## Parallel Opportunities

- T020 can run next to T018, as they are different files.
- T016 and T018 can be written while T006 or T009 wait for approval.

## Implementation Strategy

**MVP**: Phases 1-3 give a verified new app with no effect on the counter. Stop there if verification fails.

**Then**: US2 and US3 in one pull request, with the secrets created first. The switch follows in the owner's window.

## Phase 7: Convergence

- [X] T027 In `DEPLOYMENT.md` 5.11, set the app and job that are live until the switch before the manual release and way-back commands per FR-010 (partial)

## Phase 8: Convergence

- [X] T028 In `DEPLOYMENT.md` 5.8, never replace the callback list when reading it fails per FR-013 (partial)
- [X] T029 In `DEPLOYMENT.md` 5.8, deploy only if the sign-in secret was created per FR-003 (partial)
- [X] T030 In `local/domain-switch.md`, wait for the new run before trusting its result per FR-009 (partial)
- [X] T031 In `infra/consent-app.bicep`, remove the default region, which is wrong for this resource group per FR-004 (partial)
- [X] T032 Remove the unused output in `infra/consent-app.bicep` and its contract, and the unused names in `DEPLOYMENT.md` 5.1 per Constitution I (unrequested)
