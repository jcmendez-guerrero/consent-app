# Contract: Data Copy and Verification Tool

**Feature**: 009-postgresql-container-migration | File: `server/db/tools/copy-from-sqlserver.js` | Lifetime: from implementation until the acceptance period ends, then deleted (with the `mssql` dependency). In Azure it runs as the operations job (research R-15), inside the VNet.

## Commands

```text
node server/db/tools/copy-from-sqlserver.js copy
node server/db/tools/copy-from-sqlserver.js verify [--since <ISO-8601 instant>] [--json]
```

## Inputs (environment)

| Variable | Meaning |
|---|---|
| `SRC_SQL_SERVER`, `SRC_SQL_DATABASE` | Source Azure SQL, read with the job identity (`AZURE_CLIENT_ID`, `db_datareader`); locally with `az login` |
| `PG_HOST`, `PG_DATABASE`, `PG_USER`, `PG_AUTH_MODE` | Target PostgreSQL, same variables as the app (`contracts/db-access.md`) |
| `REPORT_DIR` | Directory for the written report (default `./migration-reports`, git-ignored; `/tmp/migration-reports` in the job, whose report is read from its logs with `verify --json`) |

The tool refuses to run when `SRC_*` and the target point at the same engine type or when the target host is not in the operator-supplied allow-list `TARGET_HOST_ALLOW`.

## `copy`

1. Connects to both databases; aborts if the target has any row in any business table.
2. Opens **one transaction** on the target.
3. Copies tables in dependency order: `clientes`, `mascotas`, `consentimientos`, `visitas`, `tratamientos`, `visita_contactos`, `visita_cargos`, `sesiones_firma`.
4. Row transformation: instants as JS `Date` (UTC) into `timestamptz`; `DATE` as `YYYY-MM-DD`; `BIT` as boolean; text as is; `NULL` stays `NULL`.
5. Commits only if every table copied; any error rolls everything back and leaves the target empty.
6. Prints per-table counts and exits 0 on success, 1 on failure. **It never prints row values.**

Does not copy `__migrations` (the target's own history is created by `npm run db:migrate` before the copy).

## `verify`

1. Reads every business table from both databases in primary-key order.
2. Builds the canonical string of each row and its SHA-256:
   - columns in the order of `data-model.md`;
   - instants as `YYYY-MM-DDTHH:mm:ss.SSSZ`; dates as `YYYY-MM-DD`;
   - numerics as fixed-scale strings using the column scale; booleans as `true`/`false`; `NULL` as the marker `\N`; text unchanged;
   - fields joined with the unit separator `\u001f`.
3. Compares counts and the hash set per table.
4. Writes the report; prints a one-line summary per table (`OK`, or `MISMATCH` with the **ids** only).
5. After a cutover, a full `verify` lists the ids created, changed or deleted on the target since the copy, because
   the source has not changed (rollback, FR-018).
6. `--since <instant>` instead lists, from the target only, the ids and creation times of clients, pets, consents and visits created after the instant (used for rollback, FR-018). No values.
6. Exit code: 0 all tables match, 2 any mismatch, 1 operational error.

## Report format (`--json`)

```json
{
  "runId": "string",
  "startedAt": "ISO-8601",
  "source": "server/database",
  "target": "host/database",
  "tables": [
    { "name": "consentimientos", "sourceCount": 0, "targetCount": 0, "mismatches": [], "ok": true }
  ],
  "ok": true
}
```

`mismatches` holds primary-key ids only. The report contains no personal data and no signatures.

## Safety rules

- Read-only on the source; never writes to SQL Server.
- Target writes only through `copy`, inside one transaction.
- Reports and logs contain counts, table names and ids, never row content.
- Running `copy` twice on a non-empty target fails by design; to retry, an operator drops and recreates the target schema first.
