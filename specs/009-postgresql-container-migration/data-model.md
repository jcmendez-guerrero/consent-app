# Data Model: PostgreSQL Migration

**Feature**: 009-postgresql-container-migration | **Date**: 2026-11-24, revised 2026-12-10

The business entities do **not change meaning or columns** (spec: "Business records (unchanged in meaning)"). This
document records how each existing structure maps to PostgreSQL, which silent SQL Server rules must be reproduced, and
the small set of operational records the feature itself produces. The authoritative column lists remain the end state of
`server/db/migrations/0001`–`0008` (SQL Server), which the new `0001_baseline.sql` reproduces.

## 1. Type mapping

| SQL Server | PostgreSQL | Notes |
|---|---|---|
| `NVARCHAR(n)` | `varchar(n)` | Same maximum lengths; PostgreSQL counts characters, SQL Server counts UTF-16 code units, so no value that fit before can fail now |
| `NVARCHAR(MAX)` | `text` | Includes JSON text columns and signature images (base64 PNG) |
| `CHAR(n)` (`hora_*` `CHAR(5)`, hashes `CHAR(64)`) | `char(n)` | Same padding semantics; values are already full length |
| `DATETIME2(3)` | `timestamptz(3)` | SQL Server values are UTC; the copy tool loads exact instants |
| `DATE` | `date` | Returned to JS as the raw `YYYY-MM-DD` string (parser) |
| `DECIMAL(p,s)` | `numeric(p,s)` | Returned to JS as `Number` (parser), matching `mssql` |
| `BIT` | `boolean` | Defaults `0` → `false` |
| `INT` | `integer` | `duracion_estimada_min` |
| `DEFAULT SYSUTCDATETIME()` | `DEFAULT now()` | `timestamptz` stores UTC internally |
| `ISJSON(col) = 1` | `col IS JSON` | PostgreSQL 16+; columns stay `text` |
| Named `CONSTRAINT DF_*`/`CK_*`/`FK_*` | Same names where possible | Keeps error text and the audit trail comparable |
| `dbo.` schema prefix | none (`public`) | Mechanical removal in every SQL string |

## 2. Entities (unchanged business meaning)

| Entity | Table | Key relationships | Rules that must still hold |
|---|---|---|---|
| Client | `clientes` | parent of pets and consents | `dni_nie` unique **ignoring case** (index on `upper(dni_nie)`) |
| Pet | `mascotas` | belongs to client (`ON DELETE CASCADE`) | partial index on non-null `microchip`; upsert matches client + name (case-insensitive) + compatible microchip |
| Consent | `consentimientos` | client, pet (no cascade) | `firma_tipo` ∈ {digital, papel}; `estado` ∈ {aceptado, rechazado}; `formato_aceptacion` ∈ {clausulas, bloques}; JSON columns valid (`clausulas_respuestas`, `condiciones_preexistentes`, `legal_hashes`); evidence text stored byte-for-byte |
| Visit | `visitas` | pet (`ON DELETE CASCADE`) | `estado` ∈ {ingresada, entregada}; `clausulas_respuesta_condiciones` ∈ {acepta, rechaza}; signature types ∈ {digital, papel}; `duracion_estimada_min > 0`; `parasitos_decision`, `interrupcion_causa` value lists; JSON columns valid |
| Treatment | `tratamientos` | pet (cascade), visit (no cascade) | `fuente` ∈ {ingreso, entrega}; deleted before visits in the suppression flow |
| Visit contact | `visita_contactos` | visit (cascade) | `motivo`, `canal`, `resultado` value lists |
| Visit charge | `visita_cargos` | visit (cascade), contact | `tipo`, `origen`, `respuesta` value lists; `importe >= 0`; **partial unique index** on `(visita_id) WHERE tipo = 'manipulacion'` |
| Signing session | `sesiones_firma` | none (token-addressed) | `tipo` ∈ {consentimiento, ingreso, entrega, ingreso_combinado} (`varchar(20)`); `estado` ∈ {esperando, conectada, firmada, expirada, cancelada}; unique `token_hash`; expired sessions lose `payload` and `resultado` |
| Migration history | `__migrations` | none | `filename varchar(255)` primary key, `applied_en timestamptz(3)` |

State transitions are unchanged (consent: aceptado → revocado via `revocado`; visit: ingresada → entregada; signing session: esperando → conectada → firmada | expirada | cancelada).

## 3. Silent SQL Server behaviours reproduced (from research R-5)

1. **Case-insensitive client identity**: `CREATE UNIQUE INDEX ux_clientes_dni_nie ON clientes (upper(dni_nie))`; all client lookups and upserts compare `upper(dni_nie)`.
2. **Case-insensitive pet matching**: comparisons on `nombre` and `microchip` in the pet upsert use `lower()` on both sides.
3. **Numbers**: `numeric` results are converted to JS numbers at the driver level, so JSON responses are byte-identical to today (`12.5`, not `"12.50"`).
4. **Calendar dates**: `date` results are returned as `YYYY-MM-DD` strings so no timezone arithmetic can shift a day.
5. **JSON text**: stored as `text`; never `jsonb` (would change key order and the stored evidence).

## 4. Operational records produced by this feature

These are documents, not application tables.

| Record | Fields | Produced by | Used by |
|---|---|---|---|
| Cost baseline | period (full billing month), per resource: name, SKU/tier, cost, currency; serverless min/max vCores, auto-pause delay, paused hours; App Service plan SKU; storage size; backup retention | baseline task | FR-012, FR-013, SC-001, hosting decision |
| Cost projection | new setup (PostgreSQL B1ms, Container Apps with one replica, ACR Basic, Log Analytics) and, for reference, the cheapest Azure SQL tier: monthly estimate, assumptions, calculator link | baseline task | owner cost gate (FR-013) |
| Verification report | run id, source/target identifiers, instant, per table: source count, target count, hashes compared, mismatching ids; overall pass/fail | `verify` | rehearsal, cutover, SC-002 |
| Cutover plan | window, steps, owner, announce text, abort criteria, unavailability measured in rehearsal, rollback trigger conditions, acceptance period | cutover task | FR-015..FR-019 |
| Post-cutover list | records created after the cutover instant | `verify --since` | rollback handling (FR-018) |
| Hosting decision record | decision to move (owner, 2026-12-10), expected monthly cost next to the baseline, each FR-020 capability marked kept / kept with changes / lost, risks, owner confirmation and date | decision task | FR-020, SC-007 |
| Device list | each counter workstation and tablet with a saved link to the old address, re-pointed yes/no | cutover task | FR-025 |
| Retirement record | old resource names deleted one by one, check that the storage account and new resources are intact, date, who | cleanup task | FR-019, SC-009 |

## 5. Identifiers and sizes to carry over

- Identifiers are application-generated strings (`cli_…`, `mas_…`, `vis_…`, and so on, via `server/lib/id.js`); they are copied as is.
- Largest rows are signature images (`firma*`, base64 PNG, up to roughly the 5 MB request limit in `server/index.js`); PostgreSQL `text` has no practical limit at this size and the copy runs row by row inside one transaction.
