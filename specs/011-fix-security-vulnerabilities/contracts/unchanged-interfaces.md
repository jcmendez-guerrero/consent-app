# Contract: Interfaces That Must Not Change

This feature adds no interface. The following MUST behave the same before and after (FR-007).

## HTTP API (`server/routes/`)

- Every route keeps its path, method, auth requirement, request body and response shape.
- Rate limiting still answers HTTP 429 when the limit is exceeded and recovers after the window.
- The consent guard on the server still refuses a visit for a pet with no active consent, except in the combined consent-and-entry flow.
- Exception: a critical/high fix from the FR-006 review may tighten a check (for example, reject a request that was wrongly accepted). Each such change is listed in the PR.

## SPA routes (`src/App.jsx`)

- Every route, deep link and redirect resolves to the same screen; `ProtectedRoute` still sends signed-out users to login.

## Documents

- Consent and visit PDFs keep the same content, both signatures and `LEGAL_VERSION`, and still generate in under 3 s.

## Integrations

- SiWeb360 contact sync and Blob uploads keep the same requests.

## Removed (intentionally)

- `server/db/tools/copy-from-sqlserver.js` (`copy` / `verify`) is no longer available. It was an ops-only command run through the container job, never part of the API.
