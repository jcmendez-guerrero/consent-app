# Data Model: Automatic Deployment to Azure on Merge to Main

**Feature**: [spec.md](spec.md) | **Date**: 2026-12-17

No application data changes. The "data" here is the state of one pipeline run and the Azure objects it reads or
changes. Nothing is persisted by the pipeline itself beyond the GitHub run record and the registry tag.

## Release (one `desplegar` job run)

| Field | Source | Rule |
|---|---|---|
| `commit` | `github.sha` | the merge commit on `main` |
| `tag` | first 7 characters of `commit` | image label; equal to the tag the manual flow would produce (FR-003) |
| `image` | `<registry login server>/consent-app:<tag>` | built from `commit` only |
| `previousImage` | app's current image before the update | used for rollback (FR-007) |
| `migration` | job execution status | `Succeeded` required to continue (FR-005) |
| `revision` | latest revision name after update | must run `image` and be `Healthy` |
| `httpCheck` | status of `GET /api/clientes` without session | must be `401` |
| `result` | derived | see transitions |

### State transitions

```text
queued ──► building ──► migrating ──► updating ──► checking ──► succeeded
              │             │             │            │
              ▼             ▼             └─────┬──────┘
            failed        failed                ▼
                                          rolling-back ──► rolled-back (run marked failed)
                                                │
                                                ▼
                                          failed (rollback also failed: manual 5.11)
```

- `failed` before `updating`: production untouched.
- `rolled-back`: production serves `previousImage`; the run is still red so the owner is notified. Also reached
  when the update itself fails, or the run times out or is cancelled, once `previousImage` is recorded.

The run summary is in Spanish: `succeeded` = `correcto`, `failed` = `fallido`, `rolled-back` = `revertido`,
rollback failed = `revertir falló: seguir 5.11`.

## Deployment identity

| Field | Value |
|---|---|
| Name | `azu-umi-consent-deploy-np-01` (resource group `azu-rg-app-consent-np-01`, North Europe) |
| Federated subject | `repo:jcmendez-guerrero/consent-app:ref:refs/heads/main` |
| Roles | [research.md](research.md) R-03 |

## Repository variables (not secrets)

| Name | Value |
|---|---|
| `AZURE_CLIENT_ID` | client id of the deployment identity |
| `AZURE_TENANT_ID` | tenant of the subscription |
| `AZURE_SUBSCRIPTION_ID` | subscription holding `azu-rg-app-consent-np-01` |
