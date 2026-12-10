# Plan de corte y vuelta atrás — spec 009

Cubre FR-015 a FR-019. Los comandos de PostgreSQL están en la sección 5 de `DEPLOYMENT.md`.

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
> registréis nada ni enviéis firmas a la tablet hasta que avisemos. Después, recargad la página en el
> mostrador y en las tablets.

## Antes del día

1. Servidor de producción creado, rol y esquema aplicados, base vacía (secciones 5.1 y 5.2).
2. Máquina dentro de la VNet preparada, con el repositorio, `npm ci` y `az login`.
3. Ensayo superado (T042) y revisión de seguridad aprobada (T043).
4. Paquetes de despliegue generados: la versión PostgreSQL y la anterior
   (`git archive --format=zip -o /tmp/pre-postgres.zip pre-postgres`). La etiqueta `pre-postgres` es
   local: súbela al remoto antes del día.

## Pasos

| N.º | Paso | Cómo |
| --- | --- | --- |
| 1 | Avisar | Mensaje anterior |
| 2 | Cerrar el acceso al personal | Regla de acceso de abajo |
| 3 | Anular las firmas abiertas | Sentencia de abajo, contra SQL Server |
| 4 | Copiar | `copy-from-sqlserver.js copy` |
| 5 | Verificar | `copy-from-sqlserver.js verify`: debe salir 0. Guardar el informe |
| 6 | Configurar y desplegar | Variables `PG_*` (sección 5.3) y despliegue (sección 2) |
| 7 | Probar | Desde la IP del operador: 401 sin sesión y los flujos S4 de `quickstart.md` |
| 8 | Reabrir | Quitar la regla, avisar y anotar la hora exacta: es el **instante de corte** |

Paso 2. Solo la IP del operador puede entrar (mostrador y tablets quedan fuera). Esa IP **no puede
ser la de la tienda**:

```bash
az webapp config access-restriction add \
  --name dermospa-mundo-mascotix --resource-group azu-rg-app-consent-np-01 \
  --rule-name solo-operador --action Allow --ip-address <TU_IP>/32 --priority 100
```

Paso 3. Anular las sesiones de firma abiertas, sin datos personales ni firmas:

```sql
UPDATE dbo.sesiones_firma
SET estado = 'cancelada', payload = NULL, resultado = NULL, actualizado_en = SYSUTCDATETIME()
WHERE estado IN ('esperando', 'conectada', 'firmada');
```

La app antigua sigue en marcha durante la copia, pero no escribe: nadie puede entrar y, tras este paso,
la limpieza periódica no encuentra sesiones abiertas.

Paso 8:

```bash
az webapp config access-restriction remove \
  --name dermospa-mundo-mascotix --resource-group azu-rg-app-consent-np-01 --rule-name solo-operador
```

## Cuándo abortar (antes de reabrir)

- `copy` falla o `verify` no sale 0.
- Algún flujo S4 falla y no se arregla dentro de la ventana.
- Se van a superar los 30 minutos.

Abortar: si ya se desplegó, desplegar `pre-postgres.zip` (las variables `SQL_*` siguen puestas); quitar
la regla de acceso y avisar.

## Vuelta atrás (después de reabrir)

Disparadores: pérdida o alteración de un registro, firmas o consentimientos que no se pueden guardar,
o la app no disponible sin arreglo en 30 minutos. Solo durante **el primer día de tienda**.

1. Cerrar el acceso al personal (paso 2).
2. `copy-from-sqlserver.js verify --since <instante de corte>`: lista los clientes, mascotas,
   consentimientos y visitas creados en PostgreSQL. Guardar la lista.
3. Desplegar `pre-postgres.zip`, comprobar y reabrir.
4. Volver a introducir los registros de la lista, consultándolos en PostgreSQL (se conserva intacto).

`verify --since` no lista los cambios sobre registros que ya existían (por ejemplo, la entrega de una
visita anterior al corte): el personal debe repetirlos a partir de su propio registro del día.

## Aceptación y retirada

- Periodo de aceptación: 30 días. La base SQL queda intacta y sin uso.
- Al terminar (como mucho 7 días después, SC-009): borrar la base SQL y su Private Endpoint, anotar
  recursos, fecha y quién, y completar T063 y T064.

## Resultados del ensayo

| Medida | Límite | Resultado |
| --- | --- | --- |
| Indisponibilidad | 30 min | *(pendiente)* |
| Vuelta atrás | 30 min | *(pendiente)* |
