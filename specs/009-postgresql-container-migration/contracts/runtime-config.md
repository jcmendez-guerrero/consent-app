# Contract: Runtime Configuration and Platform Settings

**Feature**: 009-postgresql-container-migration | Applies to the production app settings, `.env.example` and `DEPLOYMENT.md`.

## Environment variables

| Variable | Before | After | Notes |
|---|---|---|---|
| `SQL_SERVER` | required | **removed** | |
| `SQL_DATABASE` | required | **removed** | |
| `SQL_AUTH_MODE`, `SQL_USER`, `SQL_PASSWORD` | local only | **removed** | |
| `PG_HOST` | n/a | required | PostgreSQL server host name |
| `PG_DATABASE` | n/a | required | Database name |
| `PG_USER` | n/a | required | Database role = the identity's name (production) or a local user |
| `PG_AUTH_MODE` | n/a | optional | `password` only for localhost; unset in production |
| `PG_PASSWORD` | n/a | local only | Never set in production |
| `AZURE_CLIENT_ID` | optional | optional | User-assigned identity for the database token if used |
| `MANAGED_IDENTITY_CLIENT_ID` | required | unchanged | Blob Storage identity |
| `BLOB_CONTAINER_NAME` | optional | unchanged | |
| `SIWEB360_API_KEY` | optional | unchanged | |
| `PORT` | 8080 | unchanged | |
| `WEBSITE_NODE_DEFAULT_VERSION`, `SCM_DO_BUILD_DURING_DEPLOYMENT` | App Service | unchanged (App Service) | |

No setting may contain a database password in production (FR-008).

## Database server settings (provisioned once)

| Setting | Value |
|---|---|
| Service / tier | Azure Database for PostgreSQL Flexible Server, Burstable B1ms (confirm in calculator) |
| Version | 16 or newer |
| Region | Spain Central (EU) |
| Authentication | Microsoft Entra only (password authentication disabled) |
| Network | Private access in the existing VNet, delegated subnet, private DNS zone; public access disabled (fallback documented in `research.md` R-11) |
| TLS | Required |
| Backups | Automatic; retention ≥ current SQL retention and ≥ 7 days; one restore tested |
| Application role | Created from the app's Managed Identity; privileges limited to `SELECT, INSERT, UPDATE, DELETE` on the application tables |
| Migration role | The Entra administrator identity, used only to run `npm run db:migrate` |

## Platform settings: App Service (default path)

Unchanged apart from replacing the SQL variables with the `PG_*` variables above. VNet integration, Easy Auth (Entra, `X-MS-CLIENT-PRINCIPAL-NAME`), system-assigned identity and the zip-deploy procedure stay as in `DEPLOYMENT.md`, updated for the new database.

## Platform settings: Container Apps (only if the hosting decision is "move")

| Setting | Value |
|---|---|
| Image | `node:22-slim` base; `npm ci`, `npm run build`, start `node server/index.js`; port 8080 |
| Replicas | `minReplicas = 1`, `maxReplicas = 1` (keeps the 5-minute cleanup and the in-memory rate limiter correct, avoids cold starts on tablets) |
| Environment | Created inside the existing VNet (cannot be changed later) |
| Authentication | Built-in Entra authentication; unauthenticated requests rejected (401 for API, redirect for pages); the app registration gets the new redirect URI `https://<new-host>/.auth/login/aad/callback` |
| Identity | System-assigned identity for the database role; user-assigned identity re-attached for Blob |
| Variables | Same as the table above |
| Rollback | Revision switch; the old App Service remains stopped (not deleted) for the acceptance period |
| Old address | Redirect or documented re-pointing of tablet bookmarks and QR links (FR-025) |

## Guarantees checked in the quickstart

- Unauthenticated request to `/` and `/api/clientes` is rejected.
- `creado_por` of a record created through the UI equals the signed-in user's name.
- No setting in the platform contains a database password.
