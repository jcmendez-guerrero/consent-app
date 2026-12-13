# Plan de corte y vuelta atrás — spec 009

Cubre FR-015 a FR-019, FR-022 y FR-025 (T085; sustituye la versión sobre App Service de T041). Los
comandos exactos del job de operaciones estarán en la sección 5 de `DEPLOYMENT.md` (T074). Este
archivo solo guarda nombres, recuentos, horas y fechas: nunca datos personales.

| Recurso | Nombre |
| --- | --- |
| Web app antigua | `dermospa-mundo-mascotix` (grupo `azu-rg-app-consent-np-01`) |
| Base de datos antigua | `azu-sql-consent-app-01` en `azusqlsappconsentnp01` |
| App nueva | *(pendiente, T078)* |
| Job de operaciones | *(pendiente, T077)* |

## Quién hace qué

| Papel | Persona | Hace |
| --- | --- | --- |
| Responsable | *(pendiente)* | Aprueba coste, fecha y go/no-go; decide la vuelta atrás |
| Operador | *(pendiente)* | Ejecuta los pasos |
| Tienda | *(pendiente)* | Deja de usar la app en la ventana y prueba los flujos al reabrir |

## Ventana

- Fuera del horario de la tienda, el día anterior a uno con personal disponible para probar.
- Duración objetivo: 30 minutos como máximo (SC-003). Fecha: *(pendiente)*.

## Aviso al personal

> El *(día)* a las *(hora)* la aplicación de consentimientos estará parada unos 30 minutos. No
> registréis nada ni enviéis firmas a la tablet hasta que avisemos. La aplicación cambia de dirección:
> dejaremos el nuevo acceso en el mostrador y en las tablets.

## Lista de equipos (FR-025, T086)

Todos los equipos con un acceso guardado a la dirección antigua.

| Equipo | Tipo | Cambiado a la nueva | Vuelta probada en el ensayo |
| --- | --- | --- | --- |
| *(pendiente)* | Mostrador | | |
| *(pendiente)* | Tablet | | |

## Antes del día

1. Infraestructura nueva creada y probada (T076 a T079); la base nueva vacía, con migraciones y login
   de la app aplicados por el job.
2. La identidad del job puede leer la base antigua (T080).
3. Ensayo superado (T081 a T084 y T087), revisión de seguridad aprobada (T043) y go/no-go firmado
   (T088).
4. Lista de equipos completa.

## Pasos

| N.º | Paso | Cómo |
| --- | --- | --- |
| 1 | Avisar | Mensaje anterior |
| 2 | Parar la web app antigua | `az webapp stop --name dermospa-mundo-mascotix --resource-group azu-rg-app-consent-np-01`. Desde aquí nadie escribe en SQL |
| 3 | Esperar 10 minutos | Caducan todas las firmas abiertas (`EXPIRY_MS`); no hace falta tocar SQL |
| 4 | Desactivar la revisión nueva | `az containerapp revision deactivate`: su limpieza no toca filas durante la copia |
| 5 | Copiar | Job con `copy` |
| 6 | Verificar | Job con `verify --json`: debe salir 0. Guardar la salida (solo ids) |
| 7 | Activar la revisión nueva | `az containerapp revision activate` |
| 8 | Probar | `/api/clientes` sin sesión devuelve 401; flujos S4 de `quickstart.md` en la dirección nueva |
| 9 | Cambiar los equipos | Cada equipo de la lista, a la dirección nueva |
| 10 | Reabrir | Avisar y anotar la hora exacta: es el **instante de corte** |

Las tablets que se queden en la dirección antigua encuentran la app parada; el personal reenvía la
firma desde la dirección nueva.

## Cuándo abortar (antes de reabrir)

- `copy` falla o `verify` no sale 0.
- Algún flujo S4 falla y no se arregla dentro de la ventana.
- Se van a superar los 30 minutos.

Abortar: desactivar la revisión nueva, `az webapp start` sobre la web app antigua, devolver a la
dirección antigua los equipos ya cambiados y avisar. Antes de reintentar, vaciar la base nueva y volver
a aplicar migraciones y login con el job.

## Vuelta atrás (después de reabrir)

Disparadores: pérdida o alteración de un registro, firmas o consentimientos que no se pueden guardar,
o la app no disponible sin arreglo en 30 minutos. Solo durante **el primer día de tienda**. Objetivo:
reabrir en 30 minutos como máximo (SC-006).

1. Desactivar la revisión nueva: nadie más escribe en PostgreSQL.
2. Job con `verify --json` completo. SQL sigue como en el instante de corte, así que los ids
   discrepantes son las altas, los cambios y las bajas hechos en PostgreSQL desde entonces (entregas de
   visitas anteriores, revocaciones y supresiones incluidas). Job con `verify --since <instante de
   corte>` para las horas de alta. Guardar las dos salidas. Las diferencias en `sesiones_firma` no se
   repiten.
3. `az webapp start --name dermospa-mundo-mascotix --resource-group azu-rg-app-consent-np-01`, devolver
   los equipos a la dirección antigua y reabrir.
4. Repetir en la app antigua, **primero las revocaciones de consentimiento y las supresiones de
   datos**, después el resto de ids listados. Para consultarlos, el operador reactiva un momento la
   revisión nueva, solo lee, y la vuelve a desactivar.

## Aceptación (FR-019)

- 7 días desde el instante de corte. Inicio: 2026-12-13 12:46 UTC. Fin: 2026-12-20 12:46 UTC.
- La web app antigua sigue parada y la base SQL intacta. No se cambia nada de ellas.

## Retirada (T092, SC-009)

Tras el fin de la aceptación y con la aprobación del responsable, borrar uno a uno, nunca el grupo de
recursos:

| Recurso | Nombre | Borrado (fecha, quién) |
| --- | --- | --- |
| Web app | `dermospa-mundo-mascotix` | |
| Plan de App Service | *(nombre en el portal)* | |
| Base de datos SQL | `azu-sql-consent-app-01` | |
| Servidor SQL | `azusqlsappconsentnp01` | |
| Private endpoint de SQL y su registro DNS | `azu-pe-sqldb-app-consent-np-01` | |
| Storage account antigua (0 blobs) y su private endpoint | `azusaappconsentnp01` | |
| Base de ensayo en PostgreSQL | `consent_ensayo` | |
| URI de redirección antigua en el registro de aplicación | dirección `azurewebsites.net` | |

No se borran: la identidad asignada por usuario del Blob (la usa la app nueva), la storage account, la
VNet y las zonas DNS compartidas, el grupo de recursos y los recursos nuevos. La subred de integración
del App Service y la zona `privatelink.database.windows.net` solo con el acuerdo del responsable de la
red. Después: comprobar que la storage account y la app nueva siguen bien, y anotar todo en
`records/retirement.md`.

## Corte en producción (T089), 2026-12-13

Decidido por el responsable tras validar la app nueva con la copia de ensayo (T081, T082). Sin ensayo
de la vuelta atrás (T087) ni go/no-go formal (T088).

| Paso | Hora (UTC) | Resultado |
| --- | --- | --- |
| Migraciones en `consent` desde el job | antes de las 12:44 | 0001 y 0002 aplicadas |
| Web app antigua parada | 12:44:11 | `Stopped` |
| `copy` a `consent` | 12:44:18–12:44:51 | Correcto |
| `verify` | 12:44:57–12:45:26 | Sin diferencias |
| App y job con `PG_DATABASE=consent` | 12:46:21 | Revisión `--0000001` sana, 100 % del tráfico; sin sesión, 401 |

Filas: clientes 32, mascotas 36, consentimientos 39, visitas 17, tratamientos 4, visita_contactos 1,
visita_cargos 0, sesiones_firma 1. Indisponibilidad: unos 2 min 10 s. Lo creado en la app nueva antes
del corte quedó en `consent_ensayo`, no en `consent`.

## Resultados del ensayo (T087)

| Medida | Límite | Resultado |
| --- | --- | --- |
| Indisponibilidad estimada (pasos 2 a 10) | 30 min | *(pendiente)* |
| Duración de `copy` y de `verify` | — | *(pendiente)* |
| Vuelta atrás, hasta reabrir | 30 min | *(pendiente)* |
| La vuelta lista el registro cambiado en el ensayo | sí | *(pendiente)* |
| Caducidad de las copias de seguridad del ensayo | — | *(pendiente, fecha)* |

## Go/no-go (T088)

Responsable: *(pendiente)* — Fecha: *(pendiente)* — Coste, fecha del corte y revisión de seguridad
aprobados: *(pendiente)*
