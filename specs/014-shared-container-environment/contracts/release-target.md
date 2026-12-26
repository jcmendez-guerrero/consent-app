# Contract: release target of the `desplegar` job

Changes the "Inputs" section of `specs/012-auto-deploy-azure/contracts/deploy-job.md`. Triggers, permissions, checks and
automatic way back stay the same; one guard step is added.

| Job variable | Source |
|---|---|
| `RG` | `secrets.DEPLOY_RG` |
| `ACR` | `secrets.DEPLOY_ACR` |
| `APP` | `secrets.DEPLOY_APP` |
| `JOB` | `secrets.DEPLOY_JOB` |
| `REPO` | fixed, `consent-app` |

They are secrets only so that GitHub masks the names in public logs (SC-006).

**Guard**: the first step fails and names any empty `DEPLOY_*` entry, never its value, before signing in to Azure. A run
started by Dependabot itself gets no secrets and stops here.

**Changing it**: only when no `desplegar` run is in progress. `DEPLOY_APP` and `DEPLOY_JOB` change together.
