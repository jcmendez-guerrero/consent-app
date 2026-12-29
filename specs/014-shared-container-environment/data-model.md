# Data Model: Move the Consent App to the Shared Hosting Environment

No application data changes. These are the configuration entities.

## App deployment

| Attribute | Old app | New app | Rule |
|---|---|---|---|
| Name | current | new | Different (FR-001) |
| Environment | old | shared | Different |
| Image | current release | same | Equal at deployment, and again just before the switch |
| Identity | app identity | same | Equal |
| Settings | 8 | same 8 | Names and values equal |
| CRM key | Key Vault reference | same reference | Equal |
| Sign-in secret | own | own, new | Different (allowed by FR-002) |
| CPU / memory | 0.5 / 1 GiB | same | Equal |
| Scale | 1 to 1 | same | Equal |
| Revisions, port | single, 8080 | same | Equal |
| Ingress | external | internal, then external | External only with sign-in active (FR-017) |
| Custom domain | yes | none until the switch | FR-009 |

**States of the new app**: `absent → private → private with sign-in → public → verified → live`. Only an
ingress change separates `private with sign-in` from `public`. The owner moves it to `live`. From any state before `live`, a failure leaves the old app serving.

## Operations job

Same attributes without ingress or domain: manual trigger, parallelism 1, no retries, 1800 s limit, 8 settings, and
`node server/db/migrate.js` as its command. All equal except name and environment.

## Release target

| Repository secret | Before the switch | After the switch |
|---|---|---|
| `DEPLOY_RG` | app resource group | same |
| `DEPLOY_ACR` | shared registry | same |
| `DEPLOY_APP` | old app | new app |
| `DEPLOY_JOB` | old job | new job |

`DEPLOY_APP` and `DEPLOY_JOB` always change together.

## Public address

One hostname; its CNAME points to one app at a time; one certificate per environment. The old certificate stays with the
old environment and serves the way back.
