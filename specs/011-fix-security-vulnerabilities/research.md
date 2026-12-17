# Research: Fix Open Security Vulnerabilities and Dependabot Alerts

Snapshot: 2026-12-15. Dry run on a scratch copy of `package.json` and `package-lock.json` (npm 10.9.9, `--package-lock-only`, no install).

## R-01: Dependency fix strategy

**Finding**: In the dry run, `npm uninstall mssql`, followed by `npm update dompurify fast-xml-parser minimatch cross-spawn react-router react-router-dom`, gave `npm audit` → `found 0 vulnerabilities`. Resolved versions: `dompurify` 3.5.1, `fast-xml-parser` 5.12.1, `minimatch` 11.0.13, `cross-spawn` 7.1.2, `react-router`/`react-router-dom` 7.18.7. `tedious` and `mssql` are gone.

**Decision**: Do exactly that, using the real install instead of `--package-lock-only`, so `postinstall` also builds.

**Rationale**: Every patched version sits inside the ranges the parent packages already accept, so no `overrides` beyond the existing one is needed.

**Alternatives considered**: New `overrides` entries for each transitive package. Rejected: the parents already accept the patched versions, so overrides would only add pins to maintain. Major upgrades (`react-router` 8, `cross-spawn` 8). Rejected: not needed to close the alerts, and they risk behavior changes.

## R-02: Keeping fixes from regressing (FR-004)

**Decision**:
- Raise `react-router-dom` to `^7.18.7` in `dependencies`. It is direct, and its floor drags `react-router` with it.
- Raise `overrides.minimatch` from `^11.0.1` to `^11.0.8`.
- For `dompurify`, `fast-xml-parser` and `cross-spawn`, rely on the committed lockfile. CI and the container image install with `npm ci`, which never resolves below the lock.

**Rationale**: Raising a floor is only possible where we own the range. Adding overrides for packages we don't own is the alternative rejected in R-01.

## R-03: Removing `mssql` and the migration tool

**Finding**: `mssql` is imported only by `server/db/tools/copy-from-sqlserver.js`. Its helper `canonical.js` is imported only by that script and by `tests/unit/copy-canonical.test.mjs`. `DEPLOYMENT.md` runs the tool at line 420 (a SQL-login check) and lines 517–518 (§ 5.10 copy and verify). `server/db/pool.js` and `server/db/params.js` mention mssql only in comments that explain why values are converted; those comments stay true and are kept. `.gitignore` ignores `migration-reports/`, which is harmless and kept.

**Decision**: Delete the two tool files and the test. In `DEPLOYMENT.md`, remove the tool commands and add a one-line note that the data copy was done and the tool was removed in spec 011. Keep the record of what was done during the cut-over.

**Alternatives considered**: Upgrading to `mssql` 12.8.4. Rejected after the user confirmed (2026-12-15) that the migration is finished.

## R-04: CI allow-list

**Finding**: `.github/workflows/ci.yml` allow-lists `GHSA-g3hv-75wg-m249` (minimatch < 11.0.1, already fixed by the existing override) and `GHSA-gcqx-w48m-w2h4` (a withdrawn `deepmerge` advisory).

**Decision**: Remove `GHSA-g3hv-75wg-m249` from all three `allow-ghsas` lists. Keep `GHSA-gcqx-w48m-w2h4`; it belongs to the out-of-repo ADR-16 and is withdrawn anyway.

**Rationale**: A stale exception would hide a regression in the same package.

## R-05: Other vulnerability sources (FR-005)

**Finding**: Code scanning returned no alerts, and that may mean it is not enabled (there is no CodeQL workflow in `.github/workflows/`). Secret scanning: 0 open.

**Decision**: During implementation, record whether code scanning is enabled. Turning it on is a repository-settings change and is out of scope; note it as a follow-up if it is off.

## R-06: Trust-boundary review scope (FR-006)

**Decision**: A read-only review of:
- `server/index.js`: `trust proxy` 1, the 5 MB JSON limit, security headers
- `server/middleware/auth.js`, `rateLimiter.js` and `errorHandler.js`
- the upload in `server/routes/consentimientos.js` (multer limits and type checks)
- the routes for remote signing (`firma.js`), combined registration and session ownership (spec 008)
- the SiWeb360 integration (`siweb360.js`): secrets, outbound URL
- the SQL query building in `server/db/`

The review looks for injection, authorization gaps or IDOR, data leaks in errors, and missing limits. Critical/high findings are fixed in this feature with the smallest change and a unit test when the logic is non-trivial. Medium/low findings go into the PR description.

**Rationale**: It makes "check all the vulnerabilities" cover the app's own code, not only its dependencies, without turning into a rewrite.

## R-07: Out of scope

- `react-router` 8 and `cross-spawn` 8 majors.
- Turning on code scanning or Dependabot version updates (follow-ups).
- Retiring the old SQL Server database in Azure.
