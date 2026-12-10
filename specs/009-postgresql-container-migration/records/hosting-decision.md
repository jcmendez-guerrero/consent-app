# Decisión de alojamiento — spec 009

Estado: **incompleto**. Faltan las cifras de Azure (T004, T050, T051), la comparación final (T052) y
la decisión del responsable (T053). La comparación cualitativa está en `research.md` R-12.

## Hechos del código (T050)

- Un solo proceso Node sirve la API y la web. Al arrancar y cada 5 minutos borra los datos de las
  sesiones de firma combinadas caducadas (`server/index.js`): necesita una instancia siempre activa.
- Los límites de peticiones se cuentan en memoria: con más de una instancia se multiplicarían.
- Mientras hay una firma pendiente, el mostrador consulta la sesión cada pocos segundos.
- El enlace y el código QR de la tablet usan el nombre de host actual; también los marcadores de las
  tablets y la URI de redirección de Entra ID.

## Cifras (T004, T050, T051)

| Dato | Valor |
| --- | --- |
| SKU y coste mensual del plan de App Service | *(pendiente, portal de Azure)* |
| Peticiones reales y patrón de inactividad | *(pendiente, portal de Azure)* |
| Container Apps con `minReplicas: 1` y registro, coste mensual | *(pendiente, calculadora)* |

## Recomendación provisional

**Mantener App Service en esta entrega** y no mover el alojamiento a la vez que la base de datos. El
coste que motiva el cambio es el de SQL; una réplica de Container Apps siempre activa más el registro
probablemente cueste parecido al plan actual. Se confirma o se cambia con las cifras de arriba.

## Decisión del responsable (T053)

*(pendiente: aprobar o rechazar, con fecha)*
