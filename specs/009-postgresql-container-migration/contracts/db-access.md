# Contract: Database Access Module (`server/db/pool.js`)

**Feature**: 009-postgresql-container-migration | Consumers: every file in `server/routes/*` and `server/lib/*` that touches the database, `server/index.js`, `server/db/migrate.js`.

The HTTP API (`/api/*`) is **unchanged**: same paths, methods, request bodies, response shapes, status codes. Only the module below and the SQL text inside routes change.

## Exports

| Export | Behaviour |
|---|---|
| `getPool()` | Returns a promise for the shared pool (created once). On connection failure the cached promise is cleared so the next call retries with a fresh token. No retry-after-5-seconds wait is needed any more (there is no database to wake) |
| `sql` | Object of **inert type tokens** kept for call-site compatibility: `NVarChar`, `NVarChar(len)`, `VarChar`, `Char(len)`, `Bit`, `Int`, `Date`, `DateTime2`, `Decimal(p, s)`, `MAX`, and a `Transaction` class. The tokens carry no behaviour; PostgreSQL infers parameter types |

The pure helpers live in `server/db/params.js`, without dependencies, so CI can test them without `npm install`: `toPgQuery(text, Map)` and `TYPE_PARSERS`. `rollback()` with no open transaction does nothing. Errors raised by the module carry `esBaseDeDatos: true` (plus `statusCode: 503` for connection failures), which is what `errorHandler` checks.

A JavaScript `Date` parameter is sent in UTC (`pg.defaults.parseInputDatesAsUTC`), as `mssql` did. A parameter that PostgreSQL cannot type from context (`@x IS NULL`, `COALESCE(@x, col)`) needs a cast in the SQL (`@x::varchar`).

## Request surface (identical to today's)

```text
pool.request()
    .input(name: string, type: token, value: any)   // repeatable; also accepts (name, value)
    .query(text: string) -> Promise<{ recordset: Row[], rowsAffected: number[] }>

new sql.Transaction(pool)
    .begin() / .commit() / .rollback()
new sql.Request(transaction)   // same request surface, bound to the transaction's connection
```

- `recordset` is the array of rows; `rowsAffected[0]` is the number of rows changed (`rowCount`), so existing `!result.rowsAffected[0]` checks keep working.
- `crear()` helpers that return a request bound to either the pool or a transaction (`registros.js`, `registrosCombinados.js`) keep working.

## Placeholder translation

- Query text uses `@name` placeholders; the module rewrites them to `$1…$n` in order of first appearance and builds the value array from `.input()` calls.
- Rules: `@` inside single-quoted string literals or after `--` on the same line is **not** a placeholder; a repeated name reuses its `$n`; a placeholder without a matching `.input()` throws a plain `Error` that names the placeholder (not the value); an `.input()` never used is ignored.
- Array values are passed through as PostgreSQL arrays (used with `= ANY($n::text[])`).
- This function is pure and covered by `tests/unit/db-params.test.mjs`.

## Type parsers (set once at module load)

| PostgreSQL type | OID | Parsed to |
|---|---|---|
| `numeric` | 1700 | `Number` |
| `date` | 1082 | raw `YYYY-MM-DD` string |
| `int8` | 20 | `Number` (only counts; none of the tables use `bigint` columns) |

`timestamptz` keeps the default parser (JS `Date`), which the mappers already convert with `toISOString()`.

## Connection configuration

| Setting | Production | Local development |
|---|---|---|
| Host / database | `PG_HOST`, `PG_DATABASE` | same (port via `PGPORT`) |
| User | `PG_USER` = the identity's database role name | `PG_USER` |
| Password | **async function** returning a fresh Entra token for scope `https://ossrdbms-aad.database.windows.net/.default`, via `DefaultAzureCredential` (uses the Managed Identity in Azure, `az login` locally) | `PG_PASSWORD`, only when `PG_AUTH_MODE=password` |
| TLS | `ssl: { rejectUnauthorized: true }` (required) | `PG_SSL=false` allowed only for `localhost` |
| Pool | `max` 5, `idleTimeoutMillis` 30000, `connectionTimeoutMillis` 10000 | same |
| Identity | `AZURE_CLIENT_ID` optional for a user-assigned identity | n/a |

`PG_AUTH_MODE=password` MUST NOT be accepted when the host is not `localhost` or `127.0.0.1` (the module throws), so the escape hatch cannot reach production by mistake.

## Error behaviour

- Database errors propagate as `Error` objects with `code` (SQLSTATE) and `name`; `server/middleware/errorHandler.js` MUST respond with a generic message for any error carrying a SQLSTATE and MUST log only `name`, `code` and request path (no `message`, `detail`, `where` or parameters).
- A connection failure returns HTTP 503 with a non-technical message (spec edge case: database unreachable).

## SQL dialect rules for route code

| Was | Becomes |
|---|---|
| `dbo.table` | `table` |
| `SYSUTCDATETIME()` | `now()` |
| `DATEADD(hour, -1, SYSUTCDATETIME())` | `now() - interval '1 hour'` |
| `SELECT TOP 1 …` | `SELECT … LIMIT 1` |
| `OUTPUT inserted.id` | `RETURNING id` |
| `MERGE dbo.clientes … OUTPUT inserted.id` | `INSERT … ON CONFLICT ((upper(dni_nie))) DO UPDATE SET … RETURNING id` |
| `MERGE dbo.mascotas … OUTPUT inserted.id` | one statement: `WITH upd AS (UPDATE … RETURNING id), ins AS (INSERT … SELECT … WHERE NOT EXISTS (SELECT 1 FROM upd) RETURNING id) SELECT id FROM upd UNION ALL SELECT id FROM ins` |
| `visita_id IN (SELECT value FROM OPENJSON(@ids))` | `visita_id = ANY(@ids)` with a JS array |
| `DELETE t FROM t INNER JOIN m ON …` | `DELETE FROM t USING m WHERE m.id = t.mascota_id AND …` |
| `COALESCE`, `JOIN`, `ORDER BY`, `IN (…)` | unchanged |
| `SELECT TOP 1 1 AS x …` | `SELECT 1 AS x … LIMIT 1` |

Transactions keep the same `begin → statements → commit | rollback` shape; PostgreSQL aborts the whole transaction on the first error, which is stricter than today and consistent with the existing rollback handling.
