# Quickstart: Validate Automatic Deployment (spec 012)

**Feature**: [spec.md](spec.md) | **Contract**: [contracts/deploy-job.md](contracts/deploy-job.md)

Bash blocks run from the repository root with an admin `az login` on the app's tenant (export the tenant's
`AZURE_CONFIG_DIR` first if you have several sessions) and the variables of `DEPLOYMENT.md` 5.1.

## V1 One-time setup (owner, admin session)

Create the identity, its federated credential, the role assignments of [research.md](research.md) R-03 and the three
repository variables, as written in the new `DEPLOYMENT.md` section. Then check:

```bash
az identity federated-credential list -g $RG --identity-name azu-umi-consent-deploy-np-01 \
  --query "[].{subject:subject, issuer:issuer}" -o table
az role assignment list --assignee "$(az identity show -g $RG -n azu-umi-consent-deploy-np-01 --query principalId -o tsv)" \
  --all --query "[].{role:roleDefinitionName, scope:scope}" -o table
gh variable list
```

Expected: one subject `repo:jcmendez-guerrero/consent-app:ref:refs/heads/main`; only the roles and scopes of R-03;
the three `AZURE_*` variables; `gh secret list` shows no Azure entry.

## V2 Pull request does not deploy (FR-001, SC-003)

Open a PR. Expected: `pruebas`, `linting` and `dependencias` run; `desplegar` does not appear or is skipped.

## V3 Merge deploys (US1, SC-001, SC-002, SC-006)

Merge a small visible change with no migrations while no other deploy is running. Expected within 15 minutes: the run is green, its summary names the merge commit, and

```bash
az containerapp show -g $RG -n $APP --query "properties.template.containers[0].image" -o tsv
```

ends in `consent-app:<first 7 chars of the merge commit>`. Open the app in the browser on the counter device and see
the change; run the three form flows (Constitution II).

## V4 Failed checks block the deploy (FR-002)

Re-run a `main` run and cancel its `pruebas` job before it finishes (a failing test on `main` would need branch
protection lifted, so it is not used). Expected: `desplegar` is skipped and the app image is unchanged.

## V5 Migration first (US3)

Merge a version with a new file in `server/db/migrations/`. Expected: the summary shows a `Succeeded` job execution
before the app update, and its log says `aplicando <file>`. On the next release the log only shows `(ya aplicada)`.

## V6 Rollback (US2, SC-004)

Outside store hours and with the owner's written go-ahead, merge a PR whose only change makes `server/index.js` exit
at start (no migrations). Expected: the old revision keeps answering throughout; the run is red, its summary says
`revertido`, and within 10 minutes of the update the app's image is the previous tag again. Then merge the revert
PR and confirm it deploys normally (V3). No extra Azure resources are needed.

## V7 Concurrency (FR-010)

Merge two PRs within a minute. Expected: the second `desplegar` waits for the first; the final image is the second
merge's tag.

## V8 Log hygiene (FR-013)

Search the logs of a successful run for `PG_`, `secretref`, `keyvaultref`, `AZURE_CLIENT_ID=` and `password`.
Expected: no values (variables appear masked or not at all).
