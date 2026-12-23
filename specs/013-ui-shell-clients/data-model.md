# Data Model: Dark Mode, Global Search, Collapsible Menu and Reorganized Clients Page

**Feature**: 013-ui-shell-clients | **Date**: 2026-12-19

No database table, API or stored record changes. The feature reads what `useDB()` already provides.

## Display preferences (kept on the device)

| Key | Values | Missing or invalid |
|-----|--------|--------------------|
| `dermospa.tema` | `claro`, `oscuro` | Follow the device setting, also if it changes while the app is open |
| `dermospa.menu` | `colapsado`, `expandido` | Expanded |

Neither holds personal data. If storage is blocked, the choice lasts until the page is reloaded.

**Theme in effect**: `/firmar/…` → light; otherwise the saved choice; otherwise the device setting.

## Data read

| Entity | Fields used | Use |
|--------|-------------|-----|
| Cliente | `id, nombre_apellidos, dni_nie, telefono, email` | List, summary, search (all but `id`) |
| Mascota | `id, cliente_id, nombre, especie, raza, edad, peso_aprox_kg, microchip` | Pet tabs; search (`nombre`, `microchip`) |
| Consentimiento | `id, mascota_id, fecha, estado, revocado, firma_tipo, autoriza_fotos, consent_blob_path` | Status and actions |
| Visita | `id, mascota_id, fecha, servicios, estado` | Visit list, newest first |
| Tratamiento | `id, fecha, tipo_servicio, personal, notas, fuente` | History, loaded on demand |

## Derived: consent status of a pet

Evaluated in this order, with the existing `consentimientoVigente` and `ultimoConsentimiento`:

| Status | Condition | Text | Counts as "sin consentimiento" |
|--------|-----------|------|-------------------------------|
| Active | An accepted consent that is not revoked | "Consentimiento del {fecha}" | No |
| Rejected | The latest one is `rechazado` and not revoked | "Rechazado por el tutor el {fecha}" | Yes |
| Revoked | The latest one is revoked | "Consentimiento revocado" | Yes |
| None | No consent | "Sin consentimiento" | Yes |

"Revocado" is new wording: today it shows as "Sin consentimiento vigente". A client with no pets is not counted as
lacking a consent; the entry says "Sin mascotas".

## Search result

| Field | Meaning |
|-------|---------|
| `tipo` | `cliente` or `mascota` |
| `cliente` | The client to open |
| `mascota` | The pet to select (only when `tipo` is `mascota`) |

## Page state (Clientes)

| State | Lives in | Survives |
|-------|----------|----------|
| Selected client and pet | Address | Reload, back button |
| Filter text and "sin consentimiento" filter | Page | Opening and closing records; not leaving Clientes |
| Loaded treatment histories and upload status, by pet or consent id | Page | Switching pet or client |

Keeping history and uploads by id means a late answer can never show under another pet.
