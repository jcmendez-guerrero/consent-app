# Despliegue en Azure — DermoSpa (Mundo Mascotix)

Instrucciones para desplegar y mantener la app en Azure App Service con Azure SQL
Database. Reflejan exactamente el despliegue ya realizado en el entorno actual.

> **Corte a PostgreSQL hecho (spec 009).** Producción es la container app de la sección 5, que se publica
> sola al fusionar en `main` (5.14). Las secciones 1-3 describen la web app de App Service con Azure SQL,
> que solo se conserva hasta su retirada (5.13, T092 de la spec 009); no despliegues este código en ella. La
> versión que corresponde a Azure SQL es la etiqueta git `pre-postgres`.

## Recursos de Azure implicados

| Recurso | Nombre |
| --- | --- |
| Resource Group (app) | `azu-rg-app-consent-np-01` |
| Resource Group (red) | `azu-rg-vnet-np-01` |
| Región | Spain Central |
| App Service | `dermospa-mundo-mascotix` |
| URL pública | `https://dermospa-mundo-mascotix-bpbhaabdewa4cdgg.spaincentral-01.azurewebsites.net` |
| Servidor SQL | `azusqlsappconsentnp01.database.windows.net` |
| Base de datos | `azu-sql-consent-app-01` |
| VNet | `azu-vnet-np-01` |
| Private Endpoint (SQL) | `azu-pe-sqldb-app-consent-np-01` |

---

## 1. Configuración inicial (ya hecha una vez — solo referencia)

Estos pasos ya se ejecutaron sobre el entorno actual. Solo hace falta repetirlos si
se crea un App Service o una base de datos nuevos desde cero.

### 1.1 Managed Identity del App Service

```bash
az webapp identity assign \
  --name dermospa-mundo-mascotix \
  --resource-group azu-rg-app-consent-np-01
```

Anota el `principalId` que devuelve.

### 1.2 Variables de entorno del App Service

```bash
az webapp config appsettings set \
  --name dermospa-mundo-mascotix \
  --resource-group azu-rg-app-consent-np-01 \
  --settings \
    SQL_SERVER=azusqlsappconsentnp01.database.windows.net \
    SQL_DATABASE=azu-sql-consent-app-01 \
    WEBSITE_NODE_DEFAULT_VERSION=~20 \
    SCM_DO_BUILD_DURING_DEPLOYMENT=true
```

No hace falta ninguna variable con usuario/contraseña de SQL: la app se autentica
con la Managed Identity.

### 1.3 Usuario de la Managed Identity dentro de la base de datos

Hay que ejecutarlo conectado como el administrador de Azure AD del servidor SQL
(no como la propia Managed Identity, que todavía no existe como usuario). Desde una
máquina con Node y con `az login` hecho como ese administrador:

```bash
node -e "
import('./server/db/pool.js').then(async ({ getPool }) => {
  const pool = await getPool();
  await pool.request().query('CREATE USER [dermospa-mundo-mascotix] FROM EXTERNAL PROVIDER');
  await pool.request().query('ALTER ROLE db_datareader ADD MEMBER [dermospa-mundo-mascotix]');
  await pool.request().query('ALTER ROLE db_datawriter ADD MEMBER [dermospa-mundo-mascotix]');
  console.log('Usuario creado y roles asignados.');
  process.exit(0);
}).catch((e) => { console.error(e.message); process.exit(1); });
"
```

Si el firewall del servidor SQL bloquea tu IP, añade una regla temporal:

```bash
az sql server firewall-rule create \
  --resource-group azu-rg-app-consent-np-01 \
  --server azusqlsappconsentnp01 \
  --name TempAccess \
  --start-ip-address <TU_IP> \
  --end-ip-address <TU_IP>
```

y bórrala después con `az sql server firewall-rule delete`.

### 1.4 Esquema de la base de datos

```bash
npm run db:migrate
```

Aplica `server/db/migrations/0001_init.sql` (crea las tablas `clientes`, `mascotas`,
`consentimientos`, `visitas`). Solo hace falta ejecutarlo una vez por base de datos,
y de nuevo cada vez que se añada un fichero de migración nuevo.

### 1.5 Red privada (VNet + Private Endpoint hacia SQL)

En este entorno ya estaba provisionada de antemano (VNet `azu-vnet-np-01`, subred
delegada para el App Service, Private Endpoint hacia SQL, zona DNS privada
`privatelink.database.windows.net` enlazada). Si hay que montarla desde cero en otro
entorno:

1. VNet con una subred delegada a `Microsoft.Web/serverFarms` (para el App Service) y
   otra para el Private Endpoint.
2. `az webapp vnet-integration add` conectando el App Service a su subred.
3. `az network private-endpoint create` para el servidor SQL, `--group-id SqlServer`,
   en la subred del Private Endpoint.
4. Zona DNS privada `privatelink.database.windows.net` enlazada a la VNet, con el
   grupo de zona DNS del Private Endpoint para que el registro A se cree solo.
5. Verificar resolución DNS y, cuando funcione, desactivar el acceso público del
   servidor SQL:
   ```bash
   az sql server update \
     --resource-group azu-rg-app-consent-np-01 \
     --name azusqlsappconsentnp01 \
     --enable-public-network-access false
   ```
   **Nota**: en el entorno actual este último paso se dejó pendiente a propósito
   (el acceso público sigue activo). Hazlo cuando quieras cerrar del todo el acceso.

### 1.6 Login con Azure AD / Entra ID (Easy Auth)

Desde el Portal: **App Service → Authentication → Add identity provider → Microsoft**
(modo Express, crea el App Registration automáticamente). Para restringir el acceso
solo a cuentas concretas del personal:

1. Entra ID → **Enterprise applications** → busca la app (`dermospa-mundo-mascotix`).
2. **Properties** → activa **"Assignment required?" = Yes**.
3. **Users and groups** → añade explícitamente las cuentas autorizadas.

**Nota**: en el entorno actual hay 2 cuentas ya asignadas, pero "Assignment
required" sigue en `No` — por ahora cualquier cuenta del tenant puede entrar.
Actívalo cuando quieras restringir de verdad el acceso a esas 2 cuentas.

---

## 2. Desplegar una actualización de código (proceso repetible)

Cada vez que haya cambios para publicar:

```bash
# 1. Desde la raíz del repo, generar el paquete de despliegue
#    (excluye node_modules, dist y .git — Oryx los reconstruye en el servidor)
rm -f /tmp/deploy.zip
zip -r -q /tmp/deploy.zip . \
  -x "node_modules/*" -x "dist/*" -x ".git/*" -x ".env" -x "*.DS_Store"

# 2. Desplegar
az webapp deploy \
  --name dermospa-mundo-mascotix \
  --resource-group azu-rg-app-consent-np-01 \
  --src-path /tmp/deploy.zip \
  --type zip
```

El comando puede tardar 1-3 minutos (Oryx ejecuta `npm install`, que a su vez
dispara `npm run build` vía el script `postinstall`, y luego arranca el servidor con
`npm start`). Si el CLI da un error de timeout (504) mientras compila, no significa
que haya fallado: comprueba el estado real con:

```bash
az webapp log deployment show \
  --name dermospa-mundo-mascotix \
  --resource-group azu-rg-app-consent-np-01
```

Busca la línea `"Deployment successful. deployer = OneDeploy"`.

### Ver logs en vivo

```bash
az webapp log tail \
  --name dermospa-mundo-mascotix \
  --resource-group azu-rg-app-consent-np-01
```

---

## 3. Verificación tras el despliegue

```bash
# El App Service debe estar "Running"
az webapp show --name dermospa-mundo-mascotix --resource-group azu-rg-app-consent-np-01 \
  --query "{state:state}" -o json

# Cualquier petición sin sesión debe devolver 401 (Easy Auth bloqueando el acceso)
curl -s -o /dev/null -w "HTTP %{http_code}\n" \
  https://dermospa-mundo-mascotix-bpbhaabdewa4cdgg.spaincentral-01.azurewebsites.net/
```

Para probar el flujo completo hay que entrar desde el navegador con una cuenta
autorizada — la app pedirá el login de Microsoft antes de mostrar nada.

---

## 4. Notas de seguridad y pendientes

- **Sin migración de datos**: la primera vez que se despliega sobre una base de
  datos nueva, hace falta ejecutar `npm run db:migrate` (paso 1.4) antes de que la
  app funcione — si no, las peticiones a `/api/*` fallarán con
  `Invalid object name 'dbo.clientes'`.
- **Migración 0005 (Aceptación por bloques, recargos y firma en tablet - Feature 007)**:
  - **Pre-condición obligatoria**: Ejecutar la migración
    `server/db/migrations/0005_acceptance_blocks_charges_signing.sql` conectándose con Azure AD o mediante
    `npm run db:migrate` (con IP autorizada en firewall) **antes** de desplegar la nueva versión del backend
    y frontend. Añade columnas a `dbo.consentimientos` (`formato_aceptacion`, `legal_hashes`, `firma_sesion_id`),
    a `dbo.visitas` (`duracion_estimada_min`, `comportamiento_declarado`, `hora_inicio_servicio`, `interrumpida`,
    etc.) y crea las nuevas tablas `dbo.visita_contactos`, `dbo.visita_cargos` (con índice único filtrado para
    recargo de manipulación) y `dbo.sesiones_firma`.
  - **Refresco de dispositivos en tienda**: Tras el despliegue del App Service, se recomienda forzar un refresco (F5 / recargar pestaña) en los navegadores de las tablets o teléfonos de firma de la tienda para asegurar que cargan la versión activa del frontend (`LEGAL_VERSION = "2026-11-05.1"`), evitando alertas de desajuste de versión hash (`409 Conflict`) al transferir firmas digitales al mostrador.
- **Acceso público a SQL**: sigue activo a propósito (ver 1.5). Desactivarlo cierra
  el acceso a cualquier herramienta que no pase por la VNet, incluido este mismo
  proceso de despliegue si alguna vez necesita conectarse directamente a la base de
  datos desde fuera.
- **Assignment required en Easy Auth**: sigue sin activar (ver 1.6). Mientras tanto,
  cualquier cuenta del tenant de Azure AD puede iniciar sesión en la app, no solo
  las cuentas ya asignadas.
- **Sin CI/CD**: el despliegue es manual (comando `az webapp deploy`). Si se quiere
  automatizar con GitHub Actions más adelante, se puede generar el *publish
  profile* del App Service y usar la acción oficial `azure/webapps-deploy`.

---

## 5. PostgreSQL y Container Apps (migración, spec 009)

La app pasa de esta web app con Azure SQL (Spain Central) a una container app en North Europe, con su
base en el servidor PostgreSQL compartido `azu-psql-flex-neu-np-01`. Los PDF de consentimiento pasan a
la storage `azusaconsentnpneu01`. Las dos instalaciones conviven hasta el corte. Plan completo, corte y
vuelta atrás: `specs/009-postgresql-container-migration/` (`plan.md` y `records/cutover-plan.md`).

Los bloques son de **bash**. Se ejecutan desde la raíz del repositorio con `az login` de la cuenta
administradora de Entra ID del servidor PostgreSQL. Si tienes varias sesiones de Azure CLI, exporta
antes el `AZURE_CONFIG_DIR` de la del tenant de la app.

### 5.1 Nombres

El repositorio es público: los nombres reales se cargan de `local/names.env`, que git ignora (spec 014). Guarda una copia
fuera del repositorio; todos los valores se pueden volver a leer en Azure.

Debe definir `AZURE_CONFIG_DIR`, `SUB`, `RG` (recursos de la app), `LOC`, `RGPG` y `PG` (servidor PostgreSQL compartido),
`SA` (storage), `ACR` (registro), `APP_ID` y `JOB_ID` (identidades), `RGENV`, `ENV` y `ENV_ID` (entorno compartido), `APP`,
`JOB` y `APP_FQDN` (instalación nueva), `OLD_APP` y `OLD_JOB` (la anterior), `DOMAIN` y `CLIENT_ID` (registro de inicio de
sesión).

```bash
. local/names.env
PGHOST=$PG.postgres.database.azure.com
PGDB=consent                            # consent_ensayo para ensayos

# El registro usa un nombre de servidor con sufijo, no <nombre>.azurecr.io
ACR_LS=$(az acr show --name $ACR --query loginServer -o tsv)
APP_ID_RES=$(az identity show -g $RG -n $APP_ID --query id -o tsv)
APP_ID_CLIENT=$(az identity show -g $RG -n $APP_ID --query clientId -o tsv)
JOB_ID_RES=$(az identity show -g $RG -n $JOB_ID --query id -o tsv)
JOB_ID_CLIENT=$(az identity show -g $RG -n $JOB_ID --query clientId -o tsv)
```

### 5.2 Identidades y storage (T075, T076; hecho el 2026-12-13)

Queda como referencia, por si hubiera que rehacerlo. La app no crea entorno ni subred: usa el entorno compartido, que se
mantiene fuera de este repositorio (spec 014).

```bash
az identity create -g $RG -n $JOB_ID -l $LOC
az identity create -g $RG -n $APP_ID -l $LOC

ACR_RES=$(az acr show --name $ACR --query id -o tsv)
SA_RES=$(az storage account show --name $SA --query id -o tsv)
for OBJ in $(az identity show --ids $APP_ID_RES --query principalId -o tsv) \
           $(az identity show --ids $JOB_ID_RES --query principalId -o tsv); do
  az role assignment create --assignee-object-id $OBJ --assignee-principal-type ServicePrincipal \
    --role AcrPull --scope $ACR_RES
done
APP_OBJ=$(az identity show --ids $APP_ID_RES --query principalId -o tsv)
az role assignment create --assignee-object-id $APP_OBJ \
  --assignee-principal-type ServicePrincipal --role "Storage Blob Data Contributor" --scope $SA_RES
# Solo el secreto de SIWEB360, no todo el Key Vault
az role assignment create --assignee-object-id $APP_OBJ --assignee-principal-type ServicePrincipal \
  --role "Key Vault Secrets User" \
  --scope "$(az keyvault show -n azukvappmascotix01 --query id -o tsv)/secrets/azu-siweb-prod-api-key-01"

# Storage: contenedor privado y solo por el endpoint privado
az storage container-rm create --storage-account $SA -g $RG -n consentimientos --public-access off
az storage account update -n $SA -g $RG --default-action Deny --bypass AzureServices
```

### 5.3 Bases y logins de PostgreSQL (T076; hecho el 2026-12-13)

Con la cuenta administradora y desde tu equipo. El servidor solo admite tu IP con una regla temporal,
que se borra al terminar. El job es dueño de las dos bases y aplica las migraciones; la app solo es
miembro de `consent_app`. No se toca nada de `mmx` ni `mmi`.

```bash
MIIP=$(curl -s https://api.ipify.org)
az postgres flexible-server firewall-rule create -g $RGPG -n $PG -r tmp-consent-setup \
  --start-ip-address $MIIP --end-ip-address $MIIP
export PGHOST PGSSLMODE=require
export PGUSER=$(az postgres flexible-server microsoft-entra-admin list -g $RGPG -s $PG \
  --query "[0].principalName" -o tsv)
export PGPASSWORD=$(az account get-access-token --resource-type oss-rdbms --query accessToken -o tsv)

psql -d postgres -v ON_ERROR_STOP=1 <<'SQL'
SELECT pgaadauth_create_principal('azu-umi-consent-app-neu-np-01', false, false)
  WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'azu-umi-consent-app-neu-np-01');
SELECT pgaadauth_create_principal('azu-umi-consent-ops-np-01', false, false)
  WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'azu-umi-consent-ops-np-01');
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'consent_app') THEN
    CREATE ROLE consent_app NOLOGIN;
  END IF;
END $$;
GRANT consent_app TO "azu-umi-consent-app-neu-np-01";
GRANT "azu-umi-consent-ops-np-01" TO CURRENT_USER WITH SET TRUE;
CREATE DATABASE consent OWNER "azu-umi-consent-ops-np-01" ENCODING 'UTF8' TEMPLATE template0;
CREATE DATABASE consent_ensayo OWNER "azu-umi-consent-ops-np-01" ENCODING 'UTF8' TEMPLATE template0;
REVOKE CONNECT, TEMPORARY ON DATABASE consent, consent_ensayo FROM PUBLIC;
GRANT CONNECT ON DATABASE consent, consent_ensayo TO consent_app;
SQL

# En Azure el esquema public de una base nueva es de azure_pg_admin: sin esto el job no puede crear tablas
for DB in consent consent_ensayo; do
  psql -d $DB -v ON_ERROR_STOP=1 -c 'ALTER SCHEMA public OWNER TO "azu-umi-consent-ops-np-01"'
done

unset PGPASSWORD
az postgres flexible-server firewall-rule delete -g $RGPG -n $PG -r tmp-consent-setup --yes
```

Vaciar la base de ensayo (FR-015): con el mismo acceso temporal, `DROP DATABASE consent_ensayo;`, las
sentencias `CREATE DATABASE consent_ensayo`, `REVOKE` y `GRANT` de arriba, el `ALTER SCHEMA` de su
base y `job_run server/db/migrate.js`.

El servidor es de otro proyecto y no se ha cambiado su configuración: sigue con acceso público, la regla
de firewall que admite cualquier servicio de Azure y la autenticación por contraseña activada. Son
excepciones anotadas en `records/security-review.md`.

### 5.4 Identidades y permisos

| Identidad | Permisos |
|---|---|
| `azu-umi-consent-app-neu-np-01` (app) | Key Vault Secrets User solo sobre el secreto `azu-siweb-prod-api-key-01`, AcrPull en `$ACR`, Storage Blob Data Contributor en `$SA`, login de PostgreSQL miembro de `consent_app` |
| `azu-umi-consent-ops-np-01` (job) | AcrPull en `$ACR`, dueño de `consent` y `consent_ensayo`, lectura de la SQL antigua (5.7) y de la storage antigua para copiar los PDF (T095) |

### 5.5 Imagen (T077, y cada publicación)

```bash
TAG=$(git rev-parse --short HEAD)   # árbol limpio: la etiqueta debe ser el commit
az acr build --registry $ACR --image consent-app:$TAG .
IMAGE=$ACR_LS/consent-app:$TAG
```

`.dockerignore` deja fuera `.env*`, `.git`, `specs` y los informes de la copia.

### 5.6 Job de operaciones (T077)

Corre dentro de la red con la misma imagen: migraciones, copia y verificación.

El job se crea con la plantilla de 5.8.

```bash
# Cada ejecución: fija el comando y lánzalo (sin sobrescribir nada en el arranque).
job_run() {
  az containerapp job update --resource-group $RG --name $JOB --image $IMAGE \
    --command node --args "$@" -o none
  az containerapp job start --resource-group $RG --name $JOB --query name -o tsv
}

# Estado y salida de la última ejecución (recuentos, nombres de tabla e ids; nunca datos)
az containerapp job execution list --resource-group $RG --name $JOB \
  --query "[].{ejecucion:name, estado:properties.status, inicio:properties.startTime}" -o table
az containerapp job logs show --resource-group $RG --name $JOB --container $JOB \
  --execution <EJECUCION> --format text
```

Primera ejecución: `job_run server/db/migrate.js` (0001 y 0002; `consent_app` ya existe, así que 0002
solo concede los permisos de las tablas).

Espera a que cada ejecución termine antes de lanzar la siguiente. Una ejecución que sale con código
distinto de 0 queda como fallida. Vaciar la base tras el ensayo:
sección 5.3.

### 5.7 Lectura de la base SQL antigua para el job (T080)

En el portal, **SQL database `azu-sql-consent-app-01` → Query editor**, con la cuenta administradora de
Entra ID del servidor SQL (sustituye el nombre si `JOB_ID` es otro):

```sql
CREATE USER [azu-umi-consent-ops-np-01] FROM EXTERNAL PROVIDER;
ALTER ROLE db_datareader ADD MEMBER [azu-umi-consent-ops-np-01];
```

Es el único cambio en la base antigua; desaparece con ella en la retirada. Hecho el 2026-12-13 desde
la CLI con la cuenta administradora (regla temporal del firewall SQL para la IP propia, borrada
después).

Retirado el 2026-12-17 en la spec 011, al quitar la herramienta de copia:
`DROP USER [azu-umi-consent-ops-np-01];` en `azu-sql-consent-app-01`, con `sqlcmd` y la misma regla
temporal del firewall, borrada después. El job ya no lee la base antigua.

Si la conexión falla con *not accessible due to Azure Key Vault critical error* (`az sql db show`
da `Inaccessible`), la base ha perdido el acceso a su clave TDE (`azu-key-tde-np-01`). Con la clave
activa y el rol del Key Vault en su sitio, se revalida y vuelve a `Online` en segundos (los inicios de
sesión pueden tardar unos minutos más):

```bash
DB_RES=$(az sql db show -g $RG -s azusqlsappconsentnp01 -n azu-sql-consent-app-01 --query id -o tsv)
az rest --method post \
  --url "https://management.azure.com$DB_RES/encryptionProtector/current/revalidate?api-version=2023-08-01-preview"
```

### 5.8 Crear la app y el job en el entorno compartido (spec 014)

`infra/consent-app.bicep` crea la app, sus reglas de inicio de sesión y el job. Se lanza **una sola vez** por instalación:
repetirla sobre una app en servicio la dejaría privada, cambiaría su imagen y exigiría otro secreto. Los valores van en
`local/consent-app.bicepparam`, copiados de la instalación en servicio; no contiene secretos.

```bash
# Vista previa: 3 creaciones y ningún cambio ni borrado. Con cualquier otra cosa, no sigas.
AUTH_CLIENT_SECRET=vista-previa az deployment group what-if -g $RG --parameters local/consent-app.bicepparam

# URI de redirección nueva. La orden sustituye la lista entera: sin las actuales, nadie podría entrar en producción
URIS=$(az ad app show --id $CLIENT_ID --query "web.redirectUris" -o tsv) && [ -n "$URIS" ] &&
  az ad app update --id $CLIENT_ID --web-redirect-uris $URIS https://$APP_FQDN/.auth/login/aad/callback

# Secreto propio de esta app, sin mostrarlo; anota su caducidad (un año)
AUTH_CLIENT_SECRET=$(az ad app credential reset --id $CLIENT_ID --append --display-name $APP \
  --years 1 --query password -o tsv) && [ -n "$AUTH_CLIENT_SECRET" ] && export AUTH_CLIENT_SECRET &&
  az deployment group create -g $RG --name consent-app --parameters local/consent-app.bicepparam \
    --query properties.provisioningState -o tsv
unset AUTH_CLIENT_SECRET
```

La app nace **privada**: el servidor confía en que la plataforma exige la sesión, y las reglas se aplican después de crearla.
Ábrela solo cuando sus reglas (5.9) sean las esperadas:

```bash
az containerapp ingress update -g $RG -n $APP --type external
```

### 5.9 Inicio de sesión (T078)

Lo configura la plantilla de 5.8: Microsoft Entra ID, sesión obligatoria sin rutas excluidas (`RedirectToLoginPage`),
audiencia `api://<clientId>` y el mismo registro como única aplicación cliente permitida. Comprobación:

```bash
az rest --method get --query properties \
  --url "https://management.azure.com/subscriptions/$SUB/resourceGroups/$RG/providers/Microsoft.App/containerApps/$APP/authConfigs/current?api-version=2024-03-01"
curl -s -o /dev/null -w '%{http_code}\n' https://$APP_FQDN/api/clientes   # 401
```

El secreto de la app anterior (`container-apps-neu`) caduca el 2027-12-13. La asignación obligatoria de usuarios vive en la
aplicación empresarial y vale para todas las direcciones (sección 1.6). Comprobación: quickstart S11 (T079).

### 5.10 Copia y verificación (T081 y el corte)

La copia y la verificación ya se hicieron; el orden seguido está en
`specs/009-postgresql-container-migration/records/cutover-plan.md`. La herramienta de copia desde
SQL Server (`server/db/tools/`) y el paquete `mssql` se retiraron en la spec 011, así que la vuelta
atrás con `verify` ya no está disponible.

### 5.11 Publicar una versión y volver atrás

Desde la spec 012 esto lo hace solo el job `desplegar` al fusionar en `main` (5.14); estos pasos quedan para
publicar a mano o volver atrás.

```bash
APP=$OLD_APP JOB=$OLD_JOB          # la app en servicio; quita esta línea tras el cambio de dominio (5.15)
TAG=$(git rev-parse --short HEAD)
az acr build --registry $ACR --image consent-app:$TAG .
IMAGE=$ACR_LS/consent-app:$TAG
job_run server/db/migrate.js       # solo si la versión trae migraciones nuevas
az containerapp update --resource-group $RG --name $APP --image $IMAGE

# Volver: la etiqueta anterior
az acr repository show-tags --name $ACR --repository consent-app --orderby time_desc -o tsv
az containerapp update --resource-group $RG --name $APP --image $ACR_LS/consent-app:<ETIQUETA_ANTERIOR>

# Registros en vivo
az containerapp logs show --resource-group $RG --name $APP --follow
```

Una migración ya aplicada no se deshace al volver a la imagen anterior: las migraciones solo añaden.

### 5.12 Prueba de restauración (T084)

Elige un instante justo después de la copia del ensayo (T081), antes de probar flujos en la app nueva:

```bash
az postgres flexible-server restore --resource-group $RG --name azu-psql-consent-restaurado \
  --source-server "$(az postgres flexible-server show -g $RGPG -n $PG --query id -o tsv)" \
  --restore-time <INSTANTE_UTC_ISO8601>
```

El servidor es compartido: el restaurado lleva también `mmx` y `mmi`. Bórralo nada más comparar.

Para comparar, ejecuta el job con `PG_HOST` y `TARGET_HOST_ALLOW` apuntando al restaurado y `verify`:
los recuentos `destino=` deben coincidir con los del informe del ensayo. Después vuelve a poner
`PG_HOST` y `TARGET_HOST_ALLOW` del servidor real (`az containerapp job update --set-env-vars`) y
borra el servidor restaurado.

### 5.13 Retirada (T092)

Tras los 7 días de aceptación, según la lista de `records/cutover-plan.md`: recurso a recurso, nunca el
grupo. Después se quitan de este documento las secciones de App Service y SQL (T063).

### 5.14 Publicación automática (spec 012)

Cada push a `main` (cada PR fusionado) ejecuta el job `desplegar` de `.github/workflows/ci.yml` cuando
`pruebas` y `linting` han pasado. Hace lo mismo que 5.11, en este orden:

1. Construye `consent-app:<7 primeros caracteres del commit>` con `az acr build`.
2. Ejecuta `server/db/migrate.js` con el job de operaciones y la imagen nueva, y espera (máximo 15 min). Si
   no termina en `Succeeded`, la app no se toca.
3. Anota la imagen actual y actualiza la container app.
4. Comprueba que la revisión nueva lleva la imagen nueva y está sana, y que `/api/clientes` sin sesión
   devuelve 401 (máximo 5 min).
5. Si falla la actualización o la comprobación, o la ejecución se cancela o agota su tiempo desde el paso 3,
   vuelve a la imagen anterior. La ejecución queda en rojo igualmente y GitHub avisa.
6. Escribe en el resumen de la ejecución el commit, las imágenes, la migración, la revisión y el resultado
   (`correcto`, `fallido`, `revertido` o `revertir falló: seguir 5.11`).

Solo hay un despliegue a la vez: si se fusionan dos PR seguidos, el segundo espera y queda publicado el
último. Contrato completo: `specs/012-auto-deploy-azure/contracts/deploy-job.md`.

Como fusionar ya es publicar, la prueba en el navegador de los tres formularios en el dispositivo del
mostrador (constitución, principio II y puerta 4) se hace **antes** de fusionar.

No uses `job_run` (5.6) mientras haya un `desplegar` en marcha: los dos cambian el job de operaciones.

#### Preparación (una sola vez, con sesión de administrador)

GitHub entra en Azure con OIDC: no hay contraseñas ni claves guardadas. La identidad es un registro de aplicación
compartido con otros proyectos, con una credencial federada que solo acepta ejecuciones de `main` de este repositorio. No
tiene permisos directos sobre la base de datos, pero decide qué ejecutan la app y el job de operaciones (que entra como
propietario de la base): quien pueda fusionar en `main` puede llegar a los datos. Necesita subir imágenes al registro,
lanzar sus tareas, y modificar la app, el job y sus identidades.

El destino son cuatro secretos del repositorio. No son credenciales: son secretos para que GitHub oculte los nombres en los
registros, que son públicos. Si falta alguno, el despliegue se detiene antes de entrar en Azure. Las ejecuciones que inicia
Dependabot no los reciben y se detienen igual.

```bash
gh variable set AZURE_CLIENT_ID --body "<clientId del registro de aplicación>"
gh variable set AZURE_TENANT_ID --body "$(az account show --query tenantId -o tsv)"
gh variable set AZURE_SUBSCRIPTION_ID --body "$(az account show --query id -o tsv)"

gh secret set DEPLOY_RG --body "$RG"
gh secret set DEPLOY_ACR --body "$ACR"
gh secret set DEPLOY_APP --body "$OLD_APP"   # tras el cambio de dominio (5.15), $APP
gh secret set DEPLOY_JOB --body "$OLD_JOB"   # tras el cambio de dominio (5.15), $JOB
```

`DEPLOY_APP` y `DEPLOY_JOB` se cambian siempre juntos y sin ningún `desplegar` en marcha.

#### Si falla

- Antes del paso 3 (build, login o migración): producción no ha cambiado. Corrige y vuelve a ejecutar el
  job desde GitHub, o publica a mano con 5.11.
- `revertido`: producción vuelve a tener la imagen anterior. Mira los registros de la revisión fallida
  (`az containerapp logs show`) y corrige con un PR nuevo.
- `revertir falló: seguir 5.11`: vuelve a la etiqueta anterior a mano con 5.11.

### 5.15 Cambio de dominio al entorno compartido (spec 014)

Lo ejecuta el propietario en una ventana tranquila. Pasos, comprobaciones y punto de parada:
`specs/014-shared-container-environment/contracts/domain-switch.md`; la copia con los valores reales está en
`local/domain-switch.md`. En resumen:

1. Sin fusiones en marcha, apunta `DEPLOY_APP` y `DEPLOY_JOB` a la app nueva y repite el último despliegue de `main`.
2. Añade el dominio a la app nueva y pide el certificado en el entorno compartido, antes de tocar el CNAME.
3. Enlaza el certificado y compruébalo con `curl --resolve`.
4. Cambia el CNAME. El TXT `asuid` no cambia.

**Vuelta atrás**: CNAME a la app anterior, los dos secretos a los nombres anteriores y, si hubo una versión nueva entre medias,
esa misma imagen en la app anterior.

**Retirada**, al menos 7 días después y recurso a recurso: app anterior, job anterior, su entorno (con el certificado), su
subred, y su URI de redirección y secreto en el registro de inicio de sesión. Se conservan las dos identidades y la storage
con su endpoint privado.
