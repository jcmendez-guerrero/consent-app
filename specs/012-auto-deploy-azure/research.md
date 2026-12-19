# Research: Automatic Deployment to Azure on Merge to Main

**Feature**: [spec.md](spec.md) | **Plan**: [plan.md](plan.md) | **Date**: 2026-12-17

The manual release in `DEPLOYMENT.md` 5.11 is the baseline: build the image in the registry, run migrations with the
operations job, update the container app. Each decision below automates one of those steps with the least new code.

## R-01 Where the deploy lives

- **Decision**: A new `desplegar` job in the existing `.github/workflows/ci.yml`, with `needs: [pruebas, linting]` and
  `if: github.event_name == 'push' && github.ref == 'refs/heads/main'`.
- **Rationale**: `needs` gives FR-002 (no deploy unless tests and lint passed on the same commit) for free; the
  workflow already runs on `push` to `main` (FR-001). One file, one run per commit, one place to look (FR-011).
- **Alternatives**: a separate `deploy.yml` triggered by `workflow_run` of CI (extra file, harder to tie to the commit,
  `workflow_run` runs from the default branch's copy of the workflow); a deploy on `pull_request` `closed` + `merged`
  (misses direct pushes and runs on the PR's head, not the merge commit).

## R-02 Authenticating to Azure without stored secrets

- **Decision**: GitHub OIDC with `azure/login` and a federated credential on a new user-assigned identity
  `azu-umi-consent-deploy-np-01` in `azu-rg-app-consent-np-01`. Federated subject
  `repo:jcmendez-guerrero/consent-app:ref:refs/heads/main`, issuer `https://token.actions.githubusercontent.com`,
  audience `api://AzureADTokenExchange`. The job asks for `id-token: write`. Client id, tenant id and subscription id
  are stored as repository **variables** (identifiers, not secrets).
- **Rationale**: FR-008 / SC-005: no password or key exists anywhere; tokens last minutes and only a run from `main`
  of this repository can get one. A user-assigned identity matches the pattern already used for the app and the job
  (section 5.4) and needs no app registration.
- **Alternatives**: service principal with a client secret in repository secrets (long-lived, rotation burden,
  violates SC-005); publish profile (App Service only, not Container Apps); `environment: production` subject
  (adds an environment object nobody asked for; can be added later if an approval gate is wanted).

## R-03 Minimum Azure permissions for the deploy identity

- **Decision**:

  | Role | Scope | Why |
  |---|---|---|
  | `Container Registry Tasks Contributor` | registry `azuacrsharedmaxnp01` | `az acr build` (upload source, schedule run, read logs) |
  | `AcrPush` | same registry | the build task pushes `consent-app:<sha>` on the identity's behalf |
  | `Contributor` | container app `azu-ca-consent-np-01` only | `az containerapp update`, revision read |
  | `Contributor` | job `azu-caj-consent-ops-np-01` only | `az containerapp job update/start`, execution read |
  | `Managed Identity Operator` | identities `azu-umi-consent-app-neu-np-01` and `azu-umi-consent-ops-np-01` | ARM re-validates the attached identities on every update of the app and job |

- **Rationale**: FR-009: nothing at resource-group level, no direct data-plane roles (database, Key Vault or
  Storage), no `User Access Administrator`. `Contributor` is scoped to the two resources because there is no narrower
  built-in role that both updates the image and starts job executions.
- **Limit**: the identity chooses the image and command of the job, which runs as the database owner, and of the app.
  Whoever controls it can therefore reach the data through them. Accepted: only runs of `main` get its token, and code
  on `main` already runs with that access (`migrate.js`), so the trust boundary is what lands on `main`.
- **To verify during setup** (quickstart V1): if the registry uses ABAC repository permissions, `AcrPush` is replaced
  by `Container Registry Repository Writer` on repository `consent-app`; if `az containerapp update` and
  `az containerapp job update` succeed without `Managed Identity Operator`, drop those assignments.
- **Alternatives**: `Contributor` on the resource group (too broad: SQL, Storage, identities); building with Docker on
  the runner and pushing with `AcrPush` only (needs the registry reachable from GitHub's network and a second build
  path that differs from the manual one).

## R-04 Building the image

- **Decision**: `az acr build --registry azuacrsharedmaxnp01 --image consent-app:${GITHUB_SHA::7} .` from a clean
  checkout of the merge commit, exactly as section 5.5.
- **Rationale**: FR-003: the tag is the commit, matching existing tags and the manual rollback instructions
  (`show-tags --orderby time_desc`). Same `Dockerfile` and `.dockerignore`, no runner Docker setup. A re-run of the
  same commit rebuilds the same tag: idempotent (edge case "same commit twice").
- **Alternatives**: full 40-char SHA (breaks consistency with existing tags); `latest` (not traceable, SC-006).

## R-05 Running migrations before the app update

- **Decision**: Reuse the operations job: `az containerapp job update --image <new> --command node --args
  server/db/migrate.js`, `az containerapp job start`, then poll `az containerapp job execution show` every 10 s until
  `Succeeded` or `Failed` (timeout 15 min). Any status other than `Succeeded` fails the run before the app is touched.
- **Rationale**: FR-005 and User Story 3. `migrate.js` is already idempotent (`__migrations` table, "ya aplicada"), so
  a version without migrations is a no-op. The job runs inside the VNet with the identity that owns the database; the
  runner never reaches PostgreSQL and the deploy identity gets no direct database role (FR-009, R-03).
- **Alternatives**: running migrations at app start-up (multiple replicas could race; failure would take the app
  down instead of stopping the release); connecting from the runner (database is private-only).
- **Note**: the job keeps the `migrate.js` command afterwards. The manual `job_run` helper sets the command on every
  run, so nothing relies on its previous value.

## R-06 Post-deploy check and rollback

- **Decision**: Before updating, read the current image (`properties.template.containers[0].image`). After
  `az containerapp update --image <new>`, poll the latest revision for up to 5 min until it is the one with the new
  image and `properties.healthState == Healthy` and `runningState` is `Running` (or `RunningAtMaxScale`); then
  request `https://<fqdn>/api/clientes` and require HTTP 401. If any check fails, or the run times out or is cancelled
  after the update (`(failure() || cancelled())`): `az containerapp update --image
  <previous>`, wait for it the same way, and fail the run.
- **Rationale**: FR-006 / FR-007 / SC-004. The 401 alone only proves the auth layer is up (Easy Auth answers before
  the app), so revision health (from the platform's default TCP probe on 8080) proves the app started. In single
  revision mode the old revision keeps serving until the new one is ready, so a broken image does not cause an
  outage; the explicit update back makes the previous image the active one again.
- **Alternatives**: a new `/healthz` route (code change and an unauthenticated path to exclude from Easy Auth, against
  section 5.9); multiple-revision mode with traffic splitting (more moving parts for a single-replica app).

## R-07 One deploy at a time

- **Decision**: The workflow's `cancel-in-progress` becomes `${{ github.event_name == 'pull_request' }}`. All `main`
  runs share its group (`CI-main`), so no job-level group is needed.
- **Rationale**: FR-010. Today the workflow-level setting would cancel a running `main` run (mid-migration) when a new
  commit lands. With the change, PR runs keep cancelling superseded runs; `main` runs queue, and GitHub keeps only the
  newest pending one, so the last merge is what ends up live.
- **Alternatives**: separate workflow (R-01).

## R-08 Run summary and log hygiene

- **Decision**: Append commit, image, previous image, migration status, revision and result to `$GITHUB_STEP_SUMMARY`.
  Use `-o none` / `--query` on every `az` call that would echo configuration, and never print `az containerapp show`
  output whole (it contains environment variables and secret references).
- **Rationale**: FR-011, FR-013, SC-006.

## R-09 Pinning and hardening

- **Decision**: Pin `azure/login` to a full commit SHA with a version comment, like every other action in `ci.yml`;
  `actions/checkout` with `persist-credentials: false`; job `permissions: { contents: read, id-token: write }`.
- **Rationale**: Matches the repository's existing supply-chain rules (spec 003/006) and the Super-linter checks.
