# Contract: `infra/consent-app.bicep`

Scope: the app's resource group.

## Parameters

| Parameter | Type | Meaning |
|---|---|---|
| `location` | string | Region of the environment |
| `environmentId` | string | Resource ID of the **existing** environment |
| `appName`, `jobName` | string | New names; the job name is under 32 characters |
| `image` | string | Full image reference |
| `registryServer` | string | Registry login server |
| `appIdentityId`, `jobIdentityId` | string | Resource IDs of the existing identities |
| `appEnv`, `jobEnv` | array | Settings, copied from the live resources |
| `crmSecretUri` | string | Key Vault reference, never the value |
| `authClientId`, `authIssuer` | string | Existing sign-in registration |
| `authClientSecret` | secure string | Read from the environment variable `AUTH_CLIENT_SECRET` |

No default holds a real name or identifier.

## Resources

Creates exactly three: the container app, its `authConfigs/current` child and the job. It declares no environment, subnet,
identity, role, storage, database or Key Vault. The app is always created with **internal** ingress.

## Preview rules

3 creations, 0 changes, 0 deletions. Anything else stops the work.

## Making the app public

Done once, after the sign-in rules are checked, with `az containerapp ingress update --type external`. It is not a second
run of the template, because that would need the sign-in secret again. Its preview is the exact command plus the current
ingress settings; the only expected difference is internal to external.

**Do not run the template again** on the live app: it would make it private, set the image in the parameters and need a new
sign-in secret. Routine releases use the pipeline.
