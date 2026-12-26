# Contract: `desplegar` job in `.github/workflows/ci.yml`

## Trigger

| Event | Ref | Runs? |
|---|---|---|
| `push` | `refs/heads/main` | yes, after `pruebas` and `linting` succeed |
| `push` | any other branch | no (the workflow only has `push: branches: [main]`) |
| `pull_request` | any | no |
| re-run of a `main` run | same commit | yes; rebuilds the same tag, same result |

## Inputs

- Repository variables `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID` ([data-model.md](../data-model.md)).
- Repository secrets `DEPLOY_RG`, `DEPLOY_ACR`, `DEPLOY_APP` and `DEPLOY_JOB`: the release target, since spec 014
  ([release-target.md](../../014-shared-container-environment/contracts/release-target.md)). They are not credentials.
- Fixed name: repository `consent-app`.

## Permissions

`contents: read`, `id-token: write`. Nothing else.

## Limits

`timeout-minutes: 45`.

## Concurrency

Workflow-level group `CI-main`, shared by all `main` runs, never cancelled by a newer run.

## Steps and exit behaviour

| # | Step | Fails the run when | Production after failure |
|---|---|---|---|
| 0 | Check the release target | any `DEPLOY_*` secret is empty | untouched |
| 1 | Checkout `github.sha` | checkout error | untouched |
| 2 | Azure login (OIDC) | token refused | untouched |
| 3 | Build and push `consent-app:<tag>` | build error | untouched |
| 4 | Migrate (job with new image, wait) | execution not `Succeeded` within 15 min | untouched (only additive migrations may have run) |
| 5 | Record previous image, update app | update error | set back to the previous image, in case Azure had already accepted the change |
| 6 | Check revision healthy + `GET /api/clientes` = 401 within 5 min | the checks do not pass in time (a single failed Azure call is retried) | rolled back to previous image, then run fails |
| — | Timeout (45 min) or manual cancel once step 5 has recorded the previous image | always | rolled back to previous image (rollback step runs on `cancelled()` too) |

## Outputs

`$GITHUB_STEP_SUMMARY` lists: commit, tag, previous image, migration execution and status, active revision, HTTP
check, result. No environment variables, secret references or tokens are printed.
