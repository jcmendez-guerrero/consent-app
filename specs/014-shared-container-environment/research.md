# Research: Move the Consent App to the Shared Hosting Environment

Findings come from read-only checks on 2026-12-26 and from Microsoft Learn. Real names are left out on purpose.

## R-01 Preview before deployment

**Decision**: One Bicep template, `infra/consent-app.bicep`, previewed with `az deployment group what-if`.

**Rationale**: The repository only has CLI commands, and `az containerapp create` has no preview. Bicep is already
installed, and a template also makes both apps easy to compare.

**Alternatives considered**: CLI commands plus a printed YAML (not a real preview); Terraform (needs state storage).

## R-02 Private connections from the shared environment

**Decision**: Treat storage, PostgreSQL and Key Vault as reachable by configuration; prove it in V5 and V7.

**Rationale**: Both environments use subnets of the same VNet. The storage private endpoint is approved, its private DNS
zone is linked to that VNet and holds the right record, and neither subnet has a network security group or route table.
The storage account denies all other traffic, so a successful write can only have used the private endpoint.

**Alternatives considered**: A temporary probe container (the new app proves the same thing).

## R-03 Identical configuration

**Decision**: Fill the parameters from the live old app and job, then compare both with a normalized diff (V4).

**Rationale**: The live settings are the truth; the runbook may lag behind them. All plain settings are names, hosts or
identifiers. The two secrets are listed by name only: one is a Key Vault reference and is reused as it is.

**Alternatives considered**: Copying from `DEPLOYMENT.md` (it still documents trial values).

## R-04 Sign-in without exposure

**Decision**: Create the app with internal ingress, apply the sign-in rules, then change only the ingress to external
with one CLI command. The new app gets its own client secret on the same app registration, and its callback address is registered
in addition to the existing ones.

**Rationale**: Sign-in rules are a child resource created after the app. The server trusts the platform to enforce
sign-in, so a public app without them would serve client data to anyone. The old secret cannot be copied without reading
it. The secret goes from the command that creates it to the deployment through an environment variable and is never shown.

**Alternatives considered**: Public from the start (exposure gap); a second template run to make it public (it needs the
secret again, which is discarded after the first run); copying the old secret (breaks FR-014); managed
identity as sign-in credential (changes the sign-in configuration, not needed for the move).

## R-05 Release target

**Decision**: Move resource group, registry, app and job names from `ci.yml` to repository secrets. They start with the
old app and job; the owner changes app and job during the switch. A guard step fails if any is empty.

**Rationale**: It meets FR-010 without a code change and takes names out of a versioned file. The release identity
already has enough rights on the resource group, so no new role is needed.

**Why secrets**: the names are not credentials, but workflow logs of a public repository are public and print the job's
variables. GitHub masks secrets there, which SC-006 needs.

**Limits**: a run started by Dependabot itself does not receive these secrets, so the guard stops it. Merges made by the
owner are not affected. Old logs keep the names they already show.

**Alternatives considered**: Repository variables (visible in public logs); updating both apps in each release (runs the database update twice, more ways to fail).

## R-06 Moving the domain and certificate

**Decision**: Try to issue the certificate in the shared environment by TXT validation before touching the CNAME, with a
stop point if it fails. See [contracts/domain-switch.md](contracts/domain-switch.md).

**Rationale**: Microsoft documents only CNAME validation for a subdomain, with the CNAME already pointing at the app. The
CLI accepts `TXT`, but the documentation does not say that it issues before the CNAME moves. It also does not cover the same
hostname in two environments, or moving one without interruption. The method must therefore be tried where failure costs
nothing. The ownership code is the same for both environments, so the `asuid` record does not change.

**Fallbacks**: (a) change the CNAME first and accept a gap in HTTPS until the certificate is issued, of unknown length;
(b) import a certificate obtained elsewhere, bind it, change the CNAME, then replace it with a managed one.

**Open until the window**: whether TXT validation works in advance, and whether such a certificate renews on its own.

## R-07 Verification without side effects

**Decision**: Use a labelled client in the combined entry form and reject the terms. Upload a document to that consent,
read it inside the container, then delete the client.

**Rationale**: The combined form syncs to the CRM only when the consent is accepted; the ordinary form always syncs.
Deleting a client also deletes its documents. The app never returns document content, so the read runs in the container
with the app's own `getBlobServiceClient`.

**Alternatives considered**: The trial database (settings would no longer be identical).

## R-08 Two apps at once

**Decision**: Allow it from deployment until removal.

**Rationale**: Records and signing sessions are in the database. Rate limits are per instance, which only makes them
more lenient. Both apps run the cleanup of expired sessions, which is a repeatable delete. A link opened on one address
stays on that address.
