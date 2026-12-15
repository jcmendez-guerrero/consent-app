# Revisión de seguridad — spec 009 (T043)

Estado: **pendiente**. Se rellena sobre la infraestructura nueva, antes del corte real. Sin datos
personales: solo resultados, nombres y fechas.

| N.º | Comprobación | Cómo | Resultado |
| --- | --- | --- | --- |
| 1 | La base de datos no tiene acceso público | `az postgres flexible-server show`, apartado `network` | Excepción aceptada por el responsable (2026-12-13, T098): el servidor compartido tiene acceso público y la regla que admite cualquier servicio de Azure; la app y el job entran por el endpoint privado. |
| 2 | Solo autenticación con Entra ID | `az postgres flexible-server show`, apartado `authConfig` | Excepción aceptada por el responsable (2026-12-13, T098): el servidor compartido admite contraseña; los logins de la app y del job son de Entra ID. |
| 3 | El login de la app solo tiene el rol `consent_app` | Un `CREATE TABLE` con ese login debe fallar (job) | *(pendiente)* |
| 4 | Ninguna variable de la app contiene contraseñas | `az containerapp show`, nombres de `env`; los secretos solo como `secretRef` | Cumple (2026-12-13): SIWEB360 es referencia a Key Vault; la base usa la identidad |
| 5 | TLS obligatorio | Parámetro `require_secure_transport` = `on` | *(pendiente)* |
| 6 | Copias de seguridad con la retención acordada | Retención del servidor y prueba de restauración (T084) | *(pendiente)* |
| 7 | Una restricción violada no muestra datos personales | Provocar un duplicado y revisar la respuesta y los registros (SC-010) | *(pendiente)* |
| 8 | Sin sesión, el mismo comportamiento que la web app antigua | `az webapp auth show` frente a la app nueva; `curl` a `/api/clientes` devuelve 401 | Cumple (2026-12-13): `/` redirige al login y `/api/clientes` da 401 en las dos; una cabecera de usuario falsa también da 401 |
| 9 | Registro de contenedores sin usuario administrador | `az acr show --query adminUserEnabled` = `false` | Cumple (2026-12-13), registro compartido `azuacrsharedmaxnp01` |
| 10 | Excepción: punto de acceso público del registro (ACR Basic) | Guarda código, no datos personales, y pide Entra ID. El responsable la acepta o se pasa a Premium con endpoint privado | *(pendiente)* |
| 11 | Ninguna identidad de la app ni del job administra el servidor | `az postgres flexible-server microsoft-entra-admin list` | Cumple (2026-12-13): solo la cuenta del responsable; el job es dueño de sus dos bases |
| 12 | El secreto de autenticación es un secreto de Container Apps | `az containerapp auth show` y `az containerapp secret list` (solo nombres) | Cumple (2026-12-13): `microsoft-provider-authentication-secret` |
| 13 | La storage account solo admite las subredes necesarias | `az storage account show`, apartado `networkRuleSet` | Cumple (2026-12-13): `azusaconsentnpneu01` con Deny y solo endpoint privado |

## Dependencias (comprobado en local, T065)

`npm audit --omit=dev` marca `dompurify` y `react-router` (alta) y `fast-xml-parser` y
`react-router-dom` (moderada). Ninguna la añade esta migración; decidir si se corrigen antes del corte.

## Firma

Revisado por: *(pendiente)* — Fecha: *(pendiente)* — Resultado: *(pendiente)* — Excepción del
registro aceptada: *(pendiente)*
