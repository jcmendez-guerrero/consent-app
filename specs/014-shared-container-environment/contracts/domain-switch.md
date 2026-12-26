# Contract: switch of the public address

> **Outcome, 2026-12-26**: the owner changed the CNAME and asked for the old app, job, environment and subnet to be deleted
> before the domain was bound to the new app. The way back to the old app no longer exists. What remains is steps 2 and 4, with
> `--validation-method CNAME` (`DEPLOYMENT.md` 5.15). The rest of this file is the original plan.

Run by the owner. The copy with real names is delivered outside the repository (FR-015).

## DNS records

| Type | Name | Now | At the switch |
|---|---|---|---|
| CNAME | `<sub>` | old app's default address | new app's default address |
| TXT | `asuid.<sub>` | ownership code | no change |
| TXT | name and value given by Azure when the certificate is requested | none | temporary, only for step 3 |

## Before the window

- Verification V1-V9 has passed.
- Lower the CNAME's TTL to 300 s, at least one old TTL ahead.
- Check that the root domain has no CAA record, or that it allows `digicert.com`.

## Steps

| # | Action | Check | If it fails |
|---|---|---|---|
| 1 | Stop merging. Set `DEPLOY_APP` and `DEPLOY_JOB` to the new names and re-run the last release of `main` | The run succeeds; the **new** app has the old app's image tag and is healthy; the old app is unchanged | Set both back; nothing public changed |
| 2 | `az containerapp hostname add` on the new app | Hostname listed, not bound | Set both secrets back; nothing public changed |
| 3 | `az containerapp env certificate create --validation-method TXT` in the shared environment; add the TXT record it asks for | Certificate `Succeeded` within 30 min | **Stop point**: see below |
| 4 | `az containerapp hostname bind` with that certificate | `curl --resolve <domain>:443:<shared IP>` gives a valid certificate and 401 on `/api/clientes` | Remove the hostname; nothing public changed |
| 5 | Change the CNAME | Public resolvers return the new target; sign-in works | Way back |
| 6 | Allow merges | Next release updates the new app | Way back |

Step 1 also tests the release path to the new app before any DNS change. Until step 5 a failure means setting both
secrets back before merges resume.

**Stop point (step 3)**: the public address still points to the old app. The owner chooses one:

- **A. Postpone**: set both secrets back and allow merges. Later, import a certificate obtained elsewhere, repeat step 1
  and go on from step 4.
- **B. Accept a gap**: change the CNAME, then bind with `--validation-method CNAME`. HTTPS fails until the certificate is
  issued, so the 5 minutes of SC-004 are not guaranteed.

## Way back

1. Set the CNAME back to the old app, which keeps its hostname and certificate.
2. Set `DEPLOY_APP` and `DEPLOY_JOB` back.
3. If a release reached the new app meanwhile, set the old app to that image.

## Afterwards

- Restore the TTL and remove the temporary TXT record.
- Check that the certificate can renew. If it was issued by TXT, replace it with one validated by CNAME.

## What can be deleted once confirmed

After at least 7 days, in this order: old app, old job, old environment (with its certificate), old subnet, the old app's
callback address and its sign-in secret. **Keep** both identities, storage and its private endpoint. The old log store can go
once its logs are no longer needed.
