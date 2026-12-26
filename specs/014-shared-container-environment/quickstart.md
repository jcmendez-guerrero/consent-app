# Quickstart: validate the move

Prerequisites: Azure CLI signed in to the app's tenant, `local/names.env` loaded, and `local/consent-app.bicepparam` filled
in (see [contracts/deployment-template.md](contracts/deployment-template.md)). Never print secret values.

| # | Check | Expected |
|---|---|---|
| V1 | `az bicep build --file infra/consent-app.bicep --stdout`, then `what-if` with a dummy sign-in secret | Compiles; 3 creations, 0 changes, 0 deletions. Owner approves |
| V2 | Deploy the template | App healthy; its public address does not serve the app |
| V3 | Read `authConfigs/current` and compare it with the old app's | Same provider, client, issuer, audience, allowed application and action. Owner approves the ingress change, then public: `/` redirects to sign-in and `/api/clientes` gives 401 |
| V4 | Normalized diff of old and new app and job, secrets by name only | Only the differences allowed in spec Story 1, scenario 5 |
| V5 | Sign in; create a labelled client in the combined form with the terms **rejected**; reload | Data shown again, also from the old app. No CRM contact |
| V6 | The three form flows, consent guard, PDF and signature on the counter device | As on the old app; first page load under 2 s. The CRM contact agreed with the owner is used, or the created one is removed |
| V7 | From inside the new app, write a labelled test file with the app's storage client, read it back, compare SHA-256 and delete it. Upload a PDF through the form in V6 | Same hash; nothing left |
| V8 | Start the new job (`migrate.js`); delete the test clients in the app; list their document folders from the container | Job `Succeeded`, all "ya aplicada"; no records or documents left |
| V9 | Merge with the `DEPLOY_*` secrets set to the old names | Release updates the old app; the new app is untouched; the public address gives 401 |

After V2, V3 and V8, the public address must still give 401 on `/api/clientes` (SC-003). Merges stay paused from V1 to V8;
if one is unavoidable, set the new app to the old app's image and repeat V4.

V7 runs with `az containerapp exec`, because the app has no function that returns a document. The command imports
`server/lib/blobClient.js` and prints only the size and hash.

After V9, the switch follows [contracts/domain-switch.md](contracts/domain-switch.md).
