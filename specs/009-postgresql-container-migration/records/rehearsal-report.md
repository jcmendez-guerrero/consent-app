# Informe del ensayo — spec 009

Sin datos personales: solo resultados, nombres, recuentos y fechas.

## Inicio de sesión (T078)

Configuración de la web app antigua, leída el 2026-12-13: acción sin sesión `RedirectToLoginPage`, sin
rutas excluidas, audiencia `api://<clientId>` y el mismo registro de aplicación como única aplicación
cliente permitida. Copiada en la container app `azu-ca-consent-np-01`.

## S11, validación del alojamiento (T079)

- 2026-12-13, sin sesión (comprobado con `curl`): `/` redirige al login de Microsoft y `/api/clientes`
  devuelve 401 en las dos direcciones; con una cabecera de usuario falsificada, también 401.
- 2026-12-13: el responsable da por hecha la validación con sesión en el navegador. El detalle de cada
  punto de S11 (creado_por, limpieza de sesiones caducadas, petición 201 con 429, publicar y volver) no
  se ha anotado aquí.

## Base SQL antigua (T080)

- 2026-12-13: la base `azu-sql-consent-app-01` estaba en estado `Inaccessible` (cifrado TDE con clave
  propia `azu-key-tde-np-01`), con la clave activa y el rol del Key Vault en su sitio. Revalidada con
  `encryptionProtector/revalidate` por decisión del responsable: `Online` en 20 s; los inicios de
  sesión siguieron fallando unos minutos más.
- 2026-12-13: usuario `azu-umi-consent-ops-np-01` creado (`db_datareader`) desde la CLI con la cuenta
  administradora; regla temporal del firewall SQL creada y borrada.
- 2026-12-13: `verify` desde el job lee la base antigua. Recuentos de origen: clientes 32, mascotas
  36, consentimientos 39, visitas 17, tratamientos 4, visita_contactos 1, visita_cargos 0,
  sesiones_firma 1. Destino `consent_ensayo` vacío (sin copia todavía).

## PDF de la storage antigua (T097)

2026-12-13: la cuenta `azusaappconsentnp01` tiene un único contenedor (`consentimientos`) con 0 blobs
(métrica `BlobCount`). No hay nada que copiar.

## S3, copia y verificación (T081)

2026-12-13, sábado antes de abrir, sobre `consent_ensayo`:

| Paso | Hora (UTC) | Resultado |
| --- | --- | --- |
| Revisión de la app desactivada | 06:08:09 | 0 réplicas |
| `copy` desde el job | 06:08:22–06:09:17 (55 s) | Correcto |
| `verify` desde el job | 06:09:33–06:10:02 (29 s) | Correcto, sin diferencias |
| Revisión reactivada | 06:10:18 | Sana; `/api/clientes` sin sesión da 401 |

Ventana con la app parada: 2 min 9 s.

| Tabla | Filas copiadas | `verify` |
| --- | --- | --- |
| clientes | 32 | OK |
| mascotas | 36 | OK |
| consentimientos | 39 | OK |
| visitas | 17 | OK |
| tratamientos | 4 | OK |
| visita_contactos | 1 | OK |
| visita_cargos | 0 | OK |
| sesiones_firma | 1 | OK |

El informe JSON de `verify` quedó en el `/tmp` de la ejecución del job, que no se conserva; los
resultados por tabla son los de arriba.

