# Tasks: Automatic Deployment to Azure on Merge to Main

**Input**: Design documents from `/specs/012-auto-deploy-azure/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md),
[contracts/deploy-job.md](contracts/deploy-job.md), [quickstart.md](quickstart.md)

**Tests**: No automated test tasks (not requested). Validation is the quickstart (V1-V8) plus the existing `npm test`
and Super-linter (actionlint and shellcheck lint the workflow).

**Organization**: Tasks are grouped by user story. Almost every code task edits the same file
(`.github/workflows/ci.yml`), so few tasks are `[P]`. Tasks marked **OPERATOR** need the owner (admin Azure session,
GitHub settings or a real merge) and cannot be done by an agent alone.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: US1 = deploy on merge, US2 = safe failure and rollback, US3 = migrations first

## Conventions for every step in the `desplegar` job

- Resource names come from the job `env` only: `RG=azu-rg-app-consent-np-01`, `ACR=azuacrsharedmaxnp01`,
  `APP=azu-ca-consent-np-01`, `JOB=azu-caj-consent-ops-np-01`, `REPO=consent-app` (`DEPLOYMENT.md` 5.1).
- Every `az` call ends in `-o none` or `--query ... -o tsv`; never print `az containerapp show` whole (FR-013).
- `run:` blocks start with `set -euo pipefail`; comments in Spanish, as in the rest of `ci.yml`.
- Actions pinned by full commit SHA with a `# vX.Y.Z` comment (research R-09).

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Document and create the keyless Azure access the job needs.

- [X] T001 [P] Look up the latest `azure/login` release and its commit SHA (`gh api repos/Azure/login/releases/latest
  --jq .tag_name`, then `gh api repos/Azure/login/commits/<tag> --jq .sha`; run `export GH_TOKEN="$GH_TOKEN_OLD"`
  first) and note `uses: azure/login@<sha> # <tag>` for T005
- [X] T002 [P] Add section `### 5.14 Publicación automática (spec 012)` at the end of section 5 in `DEPLOYMENT.md`
  with: what the `desplegar` job does (build → migrate → update → check → rollback, link to
  `specs/012-auto-deploy-azure/contracts/deploy-job.md`); the one-time setup as Bash using the 5.1 variables:
  `az identity create -g $RG -n azu-umi-consent-deploy-np-01 -l $LOC`; `az identity federated-credential create
  --identity-name azu-umi-consent-deploy-np-01 -g $RG --name github-main --issuer
  https://token.actions.githubusercontent.com --subject repo:jcmendez-guerrero/consent-app:ref:refs/heads/main
  --audiences api://AzureADTokenExchange`; the role assignments of research R-03 (`Container Registry Tasks
  Contributor` and `AcrPush` on the registry id, `Contributor` on the app id and on the job id, `Managed Identity
  Operator` on `$APP_ID_RES` and `$JOB_ID_RES`, all with `--assignee-principal-type ServicePrincipal`), with the R-03
  "to verify" notes; `gh variable set AZURE_CLIENT_ID|AZURE_TENANT_ID|AZURE_SUBSCRIPTION_ID`; a "Si falla"
  paragraph pointing to 5.11 as the manual fallback and rollback; one sentence that, since a merge now goes straight to
  production, the browser check of the three form flows on the counter device (Constitution II, Gate 4) is done
  **before** merging; and one sentence that `job_run` (5.6) must not be used while a `desplegar` run is in progress,
  because both change the operations job (spec edge case)
- [ ] T003 OPERATOR: run the T002 setup with an admin session (`export AZURE_CONFIG_DIR=~/.azure-tenant-a`) and check
  it with quickstart V1; record in `DEPLOYMENT.md` 5.14 the date it was done and whether `AcrPush` or `Managed Identity
  Operator` had to change (depends on T002)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: The job shell that every story adds steps to.

- [X] T004 In `.github/workflows/ci.yml` change the workflow-level `concurrency.cancel-in-progress: true` to
  `cancel-in-progress: ${{ github.event_name == 'pull_request' }}` with a one-line Spanish comment (a `main` run must
  never be cut off mid-deploy, research R-07)
- [X] T005 In `.github/workflows/ci.yml` add job `desplegar` (name `Despliegue en Azure`) after `linting`: `needs:
  [pruebas, linting]`, `if: github.event_name == 'push' && github.ref == 'refs/heads/main'`, `runs-on: ubuntu-latest`,
  `timeout-minutes: 45` (build ~5 + migration ≤15 + check ≤5 + rollback ≤5, with margin), `permissions: { contents: read, id-token: write }`, `concurrency: { group:
  desplegar-produccion, cancel-in-progress: false }`, the `env` names from Conventions; steps: checkout (same pinned
  SHA as the other jobs, `persist-credentials: false`) and `azure/login` (SHA from T001) with `client-id: ${{
  vars.AZURE_CLIENT_ID }}`, `tenant-id: ${{ vars.AZURE_TENANT_ID }}`, `subscription-id: ${{ vars.AZURE_SUBSCRIPTION_ID
  }}` (depends on T001, T004)

**Checkpoint**: on a `main` push the job logs in to Azure and does nothing else; PR runs skip it.

---

## Phase 3: User Story 1 - Merged change reaches production without manual steps (Priority: P1) 🎯 MVP

**Goal**: Every merge to `main` with green checks is built and running in production, labelled with its commit.

**Independent Test**: quickstart V2, V3 and V4.

- [X] T006 [US1] In `.github/workflows/ci.yml` job `desplegar` add step `Construir imagen` (id `imagen`): `TAG=${GITHUB_SHA::7}`;
  `az acr build --registry "$ACR" --image "$REPO:$TAG" .` (keep the build logs: they hold no secrets); then `LS=$(az acr show --name "$ACR" --query loginServer -o tsv)` and write `tag=$TAG` and
  `image=$LS/$REPO:$TAG` to `$GITHUB_OUTPUT` (research R-04) (depends on T005)
- [X] T007 [US1] In the same job add step `Actualizar la app` (id `actualizar`): read the current image with `az
  containerapp show -g "$RG" -n "$APP" --query "properties.template.containers[0].image" -o tsv`, write it as
  `previa=` to `$GITHUB_OUTPUT`, then `az containerapp update -g "$RG" -n "$APP" --image "${{ steps.imagen.outputs.image
  }}" -o none` (pass the image through `env:` rather than inline `${{ }}` in the script, for shellcheck and injection
  hygiene) (depends on T006)
- [X] T008 [US1] Add final step `Resumen` with `if: always()` that appends to `$GITHUB_STEP_SUMMARY` a Markdown table:
  commit (`$GITHUB_SHA`), image, previous image, migration execution and status, active revision, HTTP check, and
  result (`${{ job.status }}`, or `revertido` when the rollback step ran); missing values shown as `—` (FR-011,
  data-model Release fields) (depends on T007)
- [X] T009 [P] [US1] In `DEPLOYMENT.md`, add at the top of 5.11 one line: "Desde la spec 012 esto lo hace solo el job
  `desplegar` al fusionar en `main` (5.14); estos pasos quedan para publicar a mano o volver atrás"; and replace the header note about the migration in
  progress (do not deploy before the cutover) with one saying the cutover is done, production is the container app
  (section 5) and sections 1-3 describe the old App Service kept only until its removal (T092 of spec 009)
  (depends on T002)
- [ ] T010 [US1] OPERATOR: after T003, open the PR, confirm quickstart V2 (no deploy on the PR), merge, and confirm V3
  (image tag = merge commit, summary, three form flows on the counter device) and V4 (cancelled `pruebas` → skipped
  `desplegar`) (depends on T003, T008)

**Checkpoint**: MVP — merges deploy automatically. Until US2 and US3 land, a broken image keeps the old revision
serving (single revision mode) but is not rolled back explicitly, and new migrations must be run by hand first (5.11).

---

## Phase 4: User Story 2 - A failed deployment leaves production working (Priority: P2)

**Goal**: A release that does not become healthy is reverted to the previous image and the run fails.

**Independent Test**: quickstart V6 (against a test app, never production).

- [X] T011 [US2] In `.github/workflows/ci.yml` job `desplegar`, after `actualizar`, add step `Comprobar` (id
  `comprobar`): loop every 10 s for up to 5 min until the latest revision (`az containerapp show ... --query
  properties.latestRevisionName -o tsv`) has `properties.template.containers[0].image` equal to the new image,
  `properties.healthState == Healthy` and `properties.runningState` in `Running|RunningAtMaxScale` (`az containerapp
  revision show -g "$RG" -n "$APP" --revision "$REV" --query "[properties.healthState, properties.runningState]" -o
  tsv`); then `FQDN=$(az containerapp show ... --query properties.configuration.ingress.fqdn -o tsv)` and require
  `curl -s -o /dev/null -w '%{http_code}' --max-time 30 "https://$FQDN/api/clientes"` = `401`; write `revision=` and
  `http=` to `$GITHUB_OUTPUT`; exit 1 on timeout or mismatch with a clear Spanish message (FR-006, research R-06)
  (depends on T007)
- [X] T012 [US2] Add step `Volver a la versión anterior` (id `revertir`) with `if: (failure() || cancelled()) &&
  steps.actualizar.outcome == 'success'` (a job timeout or a manual cancel reports `cancelled`, not `failure`, and must
  still revert): `az containerapp update -g "$RG" -n "$APP" --image "$PREVIA" -o none` with
  `PREVIA` from `steps.actualizar.outputs.previa` via `env:`, then the same healthy-revision wait as T011 (the ~8-line loop is
  copied: a shared script for two uses would be the premature abstraction Constitution I warns against); on success print "Revertido a $PREVIA"; the run
  stays failed either way (FR-007) (depends on T011)
- [X] T013 [US2] Update the `Resumen` step (T008) so the result reads `revertido` when `steps.revertir.outcome ==
  'success'` and `revertir falló: seguir 5.11` when it failed (depends on T008, T012)
- [ ] T014 [US2] OPERATOR: quickstart V6 in a planned window outside store hours, with the owner's written go-ahead:
  merge a PR whose only change makes `server/index.js` exit at start (no migrations), watch the run revert, then merge
  the revert PR (which deploys the good version again); record both runs in `DEPLOYMENT.md` 5.14. No extra Azure
  resources are created (depends on T013)

**Checkpoint**: the old revision keeps serving throughout, and a bad release is reverted to the previous image
within 10 minutes of the update (SC-004).

---

## Phase 5: User Story 3 - Database changes are applied before the new version goes live (Priority: P3)

**Goal**: Pending migrations run with the new image before the app is updated; a failure stops the release.

**Independent Test**: quickstart V5.

- [X] T015 [US3] In `.github/workflows/ci.yml` job `desplegar`, between `imagen` and `actualizar`, add step `Migrar`
  (id `migrar`, with `env: IMAGE: ${{ steps.imagen.outputs.image }}`): `az containerapp job update -g "$RG" -n "$JOB"
  --image "$IMAGE" --command node --args
  server/db/migrate.js -o none`; `EJ=$(az containerapp job start -g "$RG" -n "$JOB" --query name -o tsv)`; loop every
  10 s for up to 15 min on `az containerapp job execution show -g "$RG" -n "$JOB" --job-execution-name "$EJ" --query
  properties.status -o tsv` until `Succeeded` (continue) or `Failed|Stopped|Degraded` or timeout (exit 1, message
  points to `az containerapp job logs show` in 5.6); write `ejecucion=` and `estado=` to `$GITHUB_OUTPUT`, which the `Resumen` step (T008) reads as
  `steps.migrar.outputs.*` (FR-005, research R-05) (depends on T006, T008)
- [ ] T016 [US3] OPERATOR: quickstart V5 with the next release that carries a migration (or a harmless additive one,
  e.g. a comment-only `.sql`, only if the owner agrees) (depends on T015)

**Checkpoint**: all three stories work; the job order is build → migrate → update → check → rollback → summary.

---

## Phase 6: Polish & Cross-Cutting Concerns

- [X] T017 Run `npm test` and lint the workflow locally with `actionlint` if installed (otherwise rely on the PR's
  Super-linter run) and fix any finding in
  `.github/workflows/ci.yml`
- [X] T018 [P] Review `.github/workflows/ci.yml` against [contracts/deploy-job.md](contracts/deploy-job.md): trigger,
  permissions, concurrency, step order, failure behaviour; fix the contract or the job where they differ
- [ ] T019 Run `/security-review` on the PR (new production credential path; Constitution "Security & Compliance")
  and resolve findings in `.github/workflows/ci.yml` or `DEPLOYMENT.md`
- [ ] T020 OPERATOR: quickstart V7 (two quick merges) and V8 (log hygiene) on real runs; note results in
  `DEPLOYMENT.md` 5.14 (depends on T010)
- [ ] T021 Set `**Status**: Implemented` in `specs/012-auto-deploy-azure/spec.md` once T010, T014, T016 and T020 pass

---

## Dependencies & Execution Order

- **Setup**: T001 and T002 in parallel; T003 needs T002 and the owner.
- **Foundational**: T004 → T005 (same file); T005 needs T001.
- **US1**: T006 → T007 → T008; T009 any time after T002; T010 needs T003 and T008 and a real merge.
- **US2**: T011 → T012 → T013 → T014; needs T007 (and T008 for T013).
- **US3**: T015 → T016; T015 needs T006 and T008. Independent of US2.
- **Polish**: T017-T019 after the stories that will ship; T020 after T010; T021 last.

Practical note: US1, US2 and US3 can all go in **one PR** (one file); the operator checks then run after that single
merge. Splitting is possible because each phase leaves a working job.

## Parallel Example

```text
# Setup, together:
T001 (azure/login SHA lookup)   T002 (DEPLOYMENT.md 5.14)
# After T008, in parallel with workflow work:
T009 (DEPLOYMENT.md 5.11 line)  T018 (contract review)
```

## Implementation Strategy

1. **MVP (US1)**: T001-T010. Merges deploy; manual 5.11 still covers migrations and rollback.
2. **US2** next: explicit health check and rollback (safety for a counter-critical app).
3. **US3**: migrations in the pipeline; until then, a release with migrations is published by hand.
4. Recommended: implement T001-T015 in one PR, do T003 before merging, then the OPERATOR checks on the first runs.

## Phase 7: Convergence

- [X] T022 In `.github/workflows/ci.yml` job `desplegar`, make the wait loops survive a single failed Azure call:
  add `|| true` to `ESTADO=$(az containerapp job execution show …)` in `Migrar`, and to `REV=$(az containerapp show …)`
  and each `read -r IMG SALUD ESTADO < <(…)` in `Comprobar` and `Volver a la versión anterior`, so a blip means
  "not ready yet" and the loop's time limit still decides; re-run `actionlint` per FR-007, SC-004 (partial)
- [X] T023 Reword FR-009 in `specs/012-auto-deploy-azure/spec.md` and R-03 in `specs/012-auto-deploy-azure/research.md`
  (and the matching line in `DEPLOYMENT.md` 5.14): the deploy identity reaches the database only by running the ops job,
  which runs as the database-owner identity, so its trust boundary is what lands on `main`; during T003 try dropping
  `Managed Identity Operator` on the ops identity and record the result per FR-009 (contradicts)
- [X] T024 [P] Delete the unused `echo "tag=$TAG" >> "$GITHUB_OUTPUT"` line in step `Construir imagen` of
  `.github/workflows/ci.yml` per plan: deploy job contract (unrequested)
- [X] T025 [P] Delete the job-level `concurrency` block (group `desplegar-produccion`) in `.github/workflows/ci.yml`;
  the workflow-level group already serializes `main` runs with no cancel per plan: concurrency decision (unrequested)

## Phase 8: Convergence

- [X] T026 In `.github/workflows/ci.yml` step `Volver a la versión anterior`, replace `steps.actualizar.outcome ==
  'success'` with `steps.actualizar.outputs.previa != ''` (keep `(failure() || cancelled())`), so an `az containerapp
  update` that fails or is cancelled after Azure accepted the change is also reverted; match the condition in `plan.md`
  Design Notes, row 5 of `contracts/deploy-job.md` and step 5 of `DEPLOYMENT.md` 5.14 per FR-007, SC-004 (partial)
