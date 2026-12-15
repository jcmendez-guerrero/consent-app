# Contract: Runtime Configuration and Platform Settings

**Feature**: 009-postgresql-container-migration | Applies to the container app, the operations job, `.env.example` and
`DEPLOYMENT.md`. Revised 2026-12-10 for the move to Container Apps.

## Environment variables

| Variable | Old web app | Container app | Operations job | Notes |
|---|---|---|---|---|
| `SQL_SERVER`, `SQL_DATABASE` | required | **absent** | absent | Stay on the old web app until it is deleted |
| `PG_HOST` | n/a | required | required | PostgreSQL server host name |
| `PG_DATABASE` | n/a | required | required | Database name |
| `PG_USER` | n/a | app identity name | job identity name | Database role = the Entra identity's name |
| `AZURE_CLIENT_ID` | n/a | app identity client id | job identity client id | Selects the user-assigned identity for database tokens |
| `PG_AUTH_MODE`, `PG_PASSWORD`, `PG_SSL` | n/a | **absent** | absent | Local development only (`localhost`) |
| `MANAGED_IDENTITY_CLIENT_ID` | required | required, app identity client id | absent | Blob Storage identity |
| `BLOB_ACCOUNT_NAME` | n/a (was fixed in code) | `azusaconsentnpneu01` | absent | Storage account for the consent PDFs (since 2026-12-13) |
| `BLOB_CONTAINER_NAME` | optional | same value as today | absent | |
| `SIWEB360_API_KEY` | optional | Container Apps secret referencing the same Key Vault secret | absent | |
| `PORT` | 8080 | 8080 (ingress target port) | n/a | |
| `SRC_SQL_SERVER`, `SRC_SQL_DATABASE` | n/a | absent | for `copy` and `verify` | Old SQL server, read only |
| `TARGET_HOST_ALLOW` | n/a | absent | for `copy` and `verify` | Equals `PG_HOST` |
| `REPORT_DIR` | n/a | absent | `/tmp/migration-reports` | The image's working directory is not writable |
| `WEBSITE_NODE_DEFAULT_VERSION`, `SCM_DO_BUILD_DURING_DEPLOYMENT` | App Service | absent | absent | Not used by containers |

No setting may contain a database password in production (FR-008). Secrets other than database credentials (`SIWEB360_API_KEY`
and the authentication client secret) are Container Apps secrets referenced by the variables, never plain
values.

## New Azure resources (in `azu-rg-app-consent-np-01`, region Spain Central; the subnets in the VNet's group `azu-rg-vnet-np-01`)

| Resource | Settings |
|---|---|
| Subnet for PostgreSQL | In `azu-vnet-np-01`, delegated to `Microsoft.DBforPostgreSQL/flexibleServers`, `/28` or larger |
| Subnet for Container Apps | In `azu-vnet-np-01`, delegated to `Microsoft.App/environments`, `/27` or larger, fixed at creation |
| PostgreSQL Flexible Server | Burstable B1ms (confirm in calculator), version 16+, Entra-only authentication, private access with its private DNS zone, public access disabled, TLS required, backup retention ≥ the current SQL retention and ≥ 7 days |
| Log Analytics workspace | 30-day retention; receives the environment's console logs |
| Container Apps environment | Workload profiles, Consumption profile, VNet-integrated on its subnet, external ingress |
| Container registry | ACR Basic, admin user disabled, images built with `az acr build` and tagged by git commit |
| Container app | Single revision mode, `minReplicas = maxReplicas = 1`, 0.5 vCPU / 1 GiB, external ingress on port 8080, HTTPS only, user-assigned app identity (existing Blob identity) with `AcrPull` |
| Operations job | Manual trigger, same image, command per run (migrate, login script, copy, verify), new user-assigned identity |
| Job identity | New user-assigned identity: Entra administrator of the PostgreSQL server, `db_datareader` on the old SQL database, `AcrPull`; deleted at retirement |

Every new resource name is listed in `DEPLOYMENT.md` (FR-021). Nothing above modifies the storage account, the web app
or the SQL database; if the storage account restricts network access, the Container Apps subnet is added to its
allowed networks before the rehearsal.

## Database roles

| Role | Created by | Rights |
|---|---|---|
| Entra administrator | The owner's account (shared server) | Creates the logins, `consent_app` and the databases |
| Job identity login | Operator, same step | Owner of `consent` and `consent_ensayo`; runs the migrations |
| `consent_app` (`NOLOGIN`) | Migration `0002_rol_aplicacion.sql` | `SELECT, INSERT, UPDATE, DELETE` on the application tables, default privileges for future tables |
| App identity login | Operator as Entra administrator (`pgaadauth_create_principal`, `DEPLOYMENT.md` 5.3) | Member of `consent_app`; no DDL |

## Authentication (built-in, Entra)

- Same Entra app registration as the web app; the redirect URI `https://<app host>/.auth/login/aad/callback` is added
  before the rehearsal, and the old URI is removed at retirement.
- Unauthenticated action and excluded paths copied from the old web app's current setting, read with
  `az webapp auth show --name dermospa-mundo-mascotix --resource-group azu-rg-app-consent-np-01` before the app is
  created and recorded in the rehearsal report; `/api/*` must answer 401 without a session. `/.auth/login/aad` is
  the sign-in entry used by `Login.jsx`, and the SPA calls `/api/me` to learn who is signed in.
- "Assignment required" and the assigned accounts live on the enterprise application and apply to both hosts.
- The identity header `X-MS-CLIENT-PRINCIPAL-NAME` feeds `creado_por` (`server/middleware/auth.js`), unchanged.

## Address

- The default `https://<app>.<environment domain>.spaincentral.azurecontainerapps.io` host; no custom domain and no
  redirect (clarification 2026-12-10).
- Signing links and QR codes are built from `window.location.origin`, so they use the new host automatically. Saved
  bookmarks on counter workstations and tablets are re-pointed during the switch, from the list in the cutover plan.

## Publishing and going back (FR-026)

- Publish: `az acr build` with the commit as tag, then `az containerapp update --image <registry>/consent-app:<tag>`.
- Go back to the previous version: the same update with the previous tag. During the acceptance period, going back to
  the old setup is the cutover plan's rollback (old web app and SQL), not a revision change.

## Guarantees checked in the quickstart

- Unauthenticated requests behave as on the old host (same action and excluded paths); `/api/clientes` returns 401.
- `creado_por` of a record created through the UI equals the signed-in user's name.
- No setting contains a database password; the other secrets are Container Apps secrets.
- The periodic cleanup runs with one replica (logged with name and code only on error).

## As built (2026-12-13)

The owner replaced the resource plan above: region North Europe; Container Apps subnet `azu-snet-consent-aca-np-01`
(`10.0.131.0/27`) in `azu-vnet-np-02`; databases `consent` and `consent_ensayo` on the shared server
`azu-psql-flex-neu-np-01` (PostgreSQL 16, private endpoint, server settings unchanged); registry
`azuacrsharedmaxnp01` (shared); app identity `azu-umi-consent-app-neu-np-01` (new: `azu-umi-consent-kv-np-01` has regional isolation in Spain Central); job identity `azu-umi-consent-ops-np-01`
(not a server administrator); storage account `azusaconsentnpneu01` (default action Deny, private endpoint only);
Log Analytics `azu-law-consent-neu-np-01`; environment `azu-cae-consent-neu-np-01`. Names and commands:
`DEPLOYMENT.md` section 5.
