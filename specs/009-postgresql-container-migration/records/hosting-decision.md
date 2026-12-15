# Decisión de alojamiento — spec 009

Estado: **decisión tomada**, a falta de las cifras (T051) y de la confirmación por escrito (T053).
Detalle técnico en `research.md` R-12, R-15 y R-16.

## Decisión

**Mover a Container Apps junto con la base de datos a PostgreSQL** (responsable, 2026-12-10, sesión
de clarificación). La infraestructura nueva se crea en paralelo, en el grupo de recursos y la VNet
actuales; la storage account se conserva y se reutiliza; la app usa la dirección por defecto de
Container Apps; el ensayo se hace sobre la infraestructura nueva; tras 7 días de aceptación se borran
la web app y la base SQL.

## Capacidades (FR-020)

| Capacidad | Hoy (App Service) | Container Apps | Resultado |
| --- | --- | --- | --- |
| Comportamiento en reposo | Siempre activo | Una réplica fija (`minReplicas = maxReplicas = 1`), sin arranque en frío | Se mantiene |
| Inicio de sesión del personal | Easy Auth con Entra ID | Autenticación integrada, mismo registro de aplicación, nueva URI de redirección y la misma acción sin sesión | Se mantiene con cambios |
| Conexión privada a la base de datos | Integración con la VNet | Entorno en una subred nueva delegada | Se mantiene con cambios |
| Acceso a la storage account | Identidad asignada por usuario | La misma identidad | Se mantiene (ver red abajo) |
| Identidades y secretos | Ajustes del App Service | Secretos de Container Apps; identidad aparte para el job | Se mantiene con cambios |
| Despliegue repetible | Zip deploy a mano | `az acr build` y `az containerapp update --image`; volver es poner la etiqueta anterior | Se mantiene con cambios (mejora) |
| Registros | Log stream | Log Analytics, 30 días | Se mantiene con cambios |
| Limpieza periódica de firmas | Temporizador en el proceso | Igual, con una réplica | Se mantiene |
| Límite de peticiones | En memoria | Igual, con una réplica | Se mantiene |
| Dirección | `azurewebsites.net` | Dirección por defecto `azurecontainerapps.io` | Cambia: se actualizan los accesos de los equipos |
| Operación diaria | Portal del App Service | Portal de Container Apps; job para migraciones y copia | Se mantiene con cambios |

No se pierde ninguna función. Cambian la dirección y la forma de publicar.

## Red de la storage account (T075)

Cambio del responsable (2026-12-13): los PDF pasan a la storage nueva `azusaconsentnpneu01` (North
Europe). Se ha dejado con regla por defecto Deny y solo su endpoint privado; contenedor `consentimientos`
privado. La storage antigua `azusaappconsentnp01` no se toca hasta la retirada (copia: T097).

## Infraestructura creada (2026-12-13)

Región North Europe, a petición del responsable. Nuevo: subred `azu-snet-consent-aca-np-01`
(10.0.131.0/27) en `azu-vnet-np-02`, Log Analytics `azu-law-consent-neu-np-01` (30 días), entorno
`azu-cae-consent-neu-np-01`, identidad del job `azu-umi-consent-ops-np-01`, bases `consent` y
`consent_ensayo`. Reutilizado: servidor PostgreSQL compartido `azu-psql-flex-neu-np-01`, registro
compartido `azuacrsharedmaxnp01` e identidad de Key Vault. La app usa una identidad nueva, `azu-umi-consent-app-neu-np-01`, porque
`azu-umi-consent-kv-np-01` tiene aislamiento regional en Spain Central y Azure no la deja asignar en
North Europe; la antigua queda como estaba. Creados también el job `azu-caj-consent-ops-np-01`
(migraciones aplicadas en `consent_ensayo`) y la container app `azu-ca-consent-np-01` con la imagen
`a51e9e9` y el inicio de sesión de Entra ID.

## Aprobación del coste (T004, T006)

2026-12-13: el responsable aprueba seguir con la nueva infraestructura sin que se hayan anotado aquí la
línea base ni la proyección de coste. La comparación real queda para T066, tras un mes completo de
facturación.

## Riesgos

- La subred de Container Apps (`/27` o mayor) queda fijada al crear el entorno y puede necesitar la
  aprobación de la landing zone.
- La cabecera de identidad debería ser la misma que en App Service; se confirma en S11 (T079).
- ACR Basic tiene un punto de acceso público: guarda código, nunca datos personales, y pide Entra ID.
  Excepción que el responsable acepta en la revisión de seguridad, o se pasa a Premium con endpoint
  privado.
- Durante el corte hay dos direcciones; los equipos se cambian desde la lista del plan de corte.

## Esfuerzo

Código: `Dockerfile`, migración del rol, script del login de la app y guía de despliegue (T068 a
T074). Operador: infraestructura y validación (T075 a T084).

## Hechos del código

- Un solo proceso Node sirve la API y la web. Al arrancar y cada 5 minutos borra los datos de las
  sesiones de firma combinadas caducadas (`server/index.js`): necesita una instancia siempre activa.
- Los límites de peticiones se cuentan en memoria: con más de una instancia se multiplicarían.
- El enlace y el código QR de la tablet usan `window.location.origin`, así que siguen la dirección nueva
  sin cambiar código.

## Cifras (T051)

| Dato | Valor |
| --- | --- |
| SKU y coste mensual del plan de App Service | *(pendiente, T004)* |
| Coste mensual actual de Azure SQL | *(pendiente, T004)* |
| PostgreSQL B1ms con almacenamiento y copias, coste mensual | *(pendiente, T005)* |
| Container Apps, una réplica de 0,5 vCPU y 1 GiB, coste mensual | *(pendiente, T005)* |
| ACR Basic y Log Analytics, coste mensual | *(pendiente, T005)* |
| Total nuevo frente al actual | *(pendiente)* |

## Confirmación del responsable (T053)

*(pendiente: confirmar por escrito, con fecha)*
