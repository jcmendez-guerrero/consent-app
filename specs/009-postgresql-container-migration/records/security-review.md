# Revisión de seguridad — spec 009 (T043)

Estado: **pendiente**. Se rellena sobre el entorno de ensayo y antes del corte real. Sin datos
personales: solo resultados, nombres y fechas.

| N.º | Comprobación | Cómo | Resultado |
| --- | --- | --- | --- |
| 1 | La base de datos no tiene acceso público | `az postgres flexible-server show`, apartado `network` | *(pendiente)* |
| 2 | Solo autenticación con Entra ID | `az postgres flexible-server show`, apartado `authConfig` | *(pendiente)* |
| 3 | El rol de la app solo tiene SELECT, INSERT, UPDATE y DELETE | `psql -d consent -c '\dp'`; un `CREATE TABLE` con ese rol debe fallar | *(pendiente)* |
| 4 | Ningún ajuste de la app contiene contraseñas | `az webapp config appsettings list`, revisar los nombres | *(pendiente)* |
| 5 | TLS obligatorio | Parámetro `require_secure_transport` = `on` | *(pendiente)* |
| 6 | Copias de seguridad cifradas y con la retención acordada | Retención del servidor y prueba de restauración (T038) | *(pendiente)* |
| 7 | Una restricción violada no muestra datos personales | Provocar un duplicado y revisar la respuesta y el registro (SC-010) | *(pendiente)* |
| 8 | Las peticiones sin sesión se rechazan | `curl` a `/` y `/api/clientes` devuelve 401 | *(pendiente)* |

## Dependencias (comprobado en local, T065)

`npm audit --omit=dev` marca `dompurify` y `react-router` (alta) y `fast-xml-parser` y
`react-router-dom` (moderada). Ninguna la añade esta migración; decidir si se corrigen antes del corte.

## Firma

Revisado por: *(pendiente)* — Fecha: *(pendiente)* — Resultado: *(pendiente)*
