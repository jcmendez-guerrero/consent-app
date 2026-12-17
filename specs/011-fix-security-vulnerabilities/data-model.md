# Data Model: Fix Open Security Vulnerabilities and Dependabot Alerts

No application data changes. The entities below describe the work itself.

## Security alert

| Field | Values |
| --- | --- |
| source | dependabot, npm-audit, code-scanning, secret-scanning, review |
| severity | critical, high, medium, low |
| target | package@range, or file:line |
| fix | target version, removal, code change, or dismissal with reason |
| state | open → fixed \| dismissed (dismissal needs a written reason, FR-010) |

## Inventory (2026-12-15)

| Package | Dependabot alerts | Severity (max) | Path | Required | Fix |
| --- | --- | --- | --- | --- | --- |
| `cross-spawn` | #59, #61, #65 | critical | eslint (dev) | ≥ 7.1.1 | lockfile → 7.1.2 |
| `react-router` | #50, #53, #55, #56, #63, #64 | high | react-router-dom | ≥ 7.18.5 | floor `react-router-dom ^7.18.7` |
| `dompurify` | #57, #58 | high | jspdf | ≥ 3.5.0 | lockfile → 3.5.1 |
| `tedious` | #62 | high | mssql | ≥ 20.4.1 | removed with `mssql` |
| `minimatch` | #52, #60 | high | eslint, eslint-plugin-react (dev) | ≥ 11.0.8 | `overrides.minimatch ^11.0.8` |
| `fast-xml-parser` | #49, #54 | medium | @azure/storage-blob | ≥ 5.12.1 | lockfile → 5.12.1 |
| `mssql` | npm audit only | high | direct | n/a | removed |
| `react-router-dom` | npm audit only | moderate | direct | ≥ 7.18.4 | floor `^7.18.7` |

Totals: 16 Dependabot alerts (1 critical, 8 high, 6 medium, 1 low) and 8 npm-audit packages. Target: 0 and 0.

## Removed files

| File | Why it can go |
| --- | --- |
| `server/db/tools/copy-from-sqlserver.js` | Only user of `mssql`; migration finished |
| `server/db/tools/canonical.js` | Imported only by the script above and its test |
| `tests/unit/copy-canonical.test.mjs` | Tests only `canonical.js` |
