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

```bash
RG=azu-rg-app-consent-np-01             # recursos nuevos
LOC=northeurope
RGNET=azu-rg-vnet-np-01
VNET=azu-vnet-np-02                     # North Europe, emparejada con azu-vnet-np-01
SNET_CAE=azu-snet-consent-aca-np-01     # 10.0.131.0/27, delegada a Microsoft.App/environments
RGPG=azu-rg-presvetcheck-np-01
PG=azu-psql-flex-neu-np-01              # compartido (bases mmx y mmi); endpoint privado en la VNet
PGHOST=$PG.postgres.database.azure.com
PGDB=consent_ensayo                     # ensayo; en el corte, consent
SA=azusaconsentnpneu01                  # endpoint privado en la subred default; contenedor consentimientos
LAW=azu-law-consent-neu-np-01
ENV=azu-cae-consent-neu-np-01
ACR=azuacrsharedmaxnp01                 # compartido (azu-rg-shared-np-01); repositorio consent-app
APP=azu-ca-consent-np-01
JOB=azu-caj-consent-ops-np-01           # menos de 32 caracteres
APP_ID=azu-umi-consent-app-neu-np-01    # nueva, en $RG: azu-umi-consent-kv-np-01 está aislada en Spain Central
JOB_ID=azu-umi-consent-ops-np-01        # nueva, en $RG

# El registro usa un nombre de servidor con sufijo, no <nombre>.azurecr.io
ACR_LS=$(az acr show --name $ACR --query loginServer -o tsv)
APP_ID_RES=$(az identity show -g $RG -n $APP_ID --query id -o tsv)
APP_ID_CLIENT=$(az identity show -g $RG -n $APP_ID --query clientId -o tsv)
JOB_ID_RES=$(az identity show -g $RG -n $JOB_ID --query id -o tsv)
JOB_ID_CLIENT=$(az identity show -g $RG -n $JOB_ID --query clientId -o tsv)
```

### 5.2 Red, registros, entorno e identidad del job (T075, T076; hecho el 2026-12-13)

Queda como referencia, por si hubiera que rehacerlo.

```bash
az network vnet subnet create --resource-group $RGNET --vnet-name $VNET --name $SNET_CAE \
  --address-prefixes 10.0.131.0/27 --delegations Microsoft.App/environments
az monitor log-analytics workspace create -g $RG -n $LAW -l $LOC --retention-time 30
az identity create -g $RG -n $JOB_ID -l $LOC
az identity create -g $RG -n $APP_ID -l $LOC

LAW_CID=$(az monitor log-analytics workspace show -g $RG -n $LAW --query customerId -o tsv)
LAW_KEY=$(az monitor log-analytics workspace get-shared-keys -g $RG -n $LAW --query primarySharedKey -o tsv)
az containerapp env create --resource-group $RG --name $ENV --location $LOC --enable-workload-profiles \
  --infrastructure-subnet-resource-id \
    "$(az network vnet subnet show -g $RGNET --vnet-name $VNET -n $SNET_CAE --query id -o tsv)" \
  --logs-destination log-analytics --logs-workspace-id $LAW_CID --logs-workspace-key "$LAW_KEY"
unset LAW_KEY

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

```bash
az containerapp job create --resource-group $RG --name $JOB --environment $ENV \
  --trigger-type Manual --parallelism 1 --replica-retry-limit 0 --replica-timeout 1800 \
  --image $IMAGE --registry-server $ACR_LS --registry-identity $JOB_ID_RES \
  --mi-user-assigned $JOB_ID_RES --cpu 0.5 --memory 1.0Gi \
  --command node --args server/db/migrate.js \
  --env-vars PG_HOST=$PGHOST PG_DATABASE=$PGDB PG_USER=$JOB_ID AZURE_CLIENT_ID=$JOB_ID_CLIENT \
    TARGET_HOST_ALLOW=$PGHOST REPORT_DIR=/tmp/migration-reports \
    SRC_SQL_SERVER=azusqlsappconsentnp01.database.windows.net SRC_SQL_DATABASE=azu-sql-consent-app-01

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

### 5.8 Container app (T078; hecha el 2026-12-13 con la imagen `a51e9e9` y `PG_DATABASE=consent_ensayo`)

Valores que se copian de la web app (sin mostrarlos en pantalla):

```bash
OLD=dermospa-mundo-mascotix
BLOB_CONTAINER=$(az webapp config appsettings list -n $OLD -g $RG \
  --query "[?name=='BLOB_CONTAINER_NAME'].value" -o tsv)
# En la web app es una referencia a Key Vault (VaultName=azukvappmascotix01;
# SecretName=azu-siweb-prod-api-key-01): se reutiliza el mismo secreto, no su valor.
SIWEB_URI=https://azukvappmascotix01.vault.azure.net/secrets/azu-siweb-prod-api-key-01

az containerapp create --resource-group $RG --name $APP --environment $ENV \
  --image $IMAGE --registry-server $ACR_LS --registry-identity $APP_ID_RES \
  --user-assigned $APP_ID_RES \
  --ingress external --target-port 8080 \
  --revisions-mode single --min-replicas 1 --max-replicas 1 --cpu 0.5 --memory 1.0Gi \
  --secrets "siweb360-api-key=keyvaultref:$SIWEB_URI,identityref:$APP_ID_RES" \
  --env-vars PG_HOST=$PGHOST PG_DATABASE=$PGDB PG_USER=$APP_ID \
    AZURE_CLIENT_ID=$APP_ID_CLIENT MANAGED_IDENTITY_CLIENT_ID=$APP_ID_CLIENT BLOB_ACCOUNT_NAME=$SA \
    BLOB_CONTAINER_NAME=${BLOB_CONTAINER:-consentimientos} SIWEB360_API_KEY=secretref:siweb360-api-key # gitleaks:allow (nombre del secreto, no su valor)

APP_FQDN=$(az containerapp show -g $RG -n $APP --query properties.configuration.ingress.fqdn -o tsv)
```

Si la web app no tiene `SIWEB360_API_KEY`, quita el secreto y esa variable. Ninguna variable lleva
contraseñas de base de datos (FR-008).

### 5.9 Inicio de sesión (T078)

Primero, lo que hay hoy (`unauthenticatedClientAction`, `excludedPaths`, `clientId`, `issuer`,
`allowedAudiences`). Leído el 2026-12-13: `RedirectToLoginPage`, sin rutas excluidas, audiencia
`api://<clientId>` y el mismo registro como única aplicación cliente permitida:

```bash
az webapp auth show --name dermospa-mundo-mascotix --resource-group $RG
```

Después, lo mismo en la container app:

```bash
CLIENT_ID=<clientId del registro de aplicación, de az webapp auth show>
ISSUER=https://sts.windows.net/$(az account show --query tenantId -o tsv)/v2.0

# URI de redirección nueva, conservando las actuales
URIS=$(az ad app show --id $CLIENT_ID --query "web.redirectUris" -o tsv)
az ad app update --id $CLIENT_ID --web-redirect-uris $URIS https://$APP_FQDN/.auth/login/aad/callback

# Secreto propio de Container Apps; anota su caducidad. Se guarda como secreto, no como variable.
SECRETO=$(az ad app credential reset --id $CLIENT_ID --append --display-name container-apps \
  --years 1 --query password -o tsv)
az containerapp auth microsoft update --resource-group $RG --name $APP \
  --client-id $CLIENT_ID --client-secret "$SECRETO" --issuer $ISSUER --yes
unset SECRETO

# La misma acción que la web app y sin rutas excluidas
az containerapp auth update --resource-group $RG --name $APP --enabled true \
  --action RedirectToLoginPage --redirect-provider azureactivedirectory

# Audiencia y única aplicación cliente permitida, como en la web app (la CLI no tiene opción para la segunda)
U="https://management.azure.com$(az containerapp show -g $RG -n $APP --query id -o tsv)/authConfigs/current?api-version=2024-03-01"
az rest --method get --url "$U" | python3 -c '
import json, sys
d = json.load(sys.stdin); a = d["properties"]["identityProviders"]["azureActiveDirectory"]
a.setdefault("validation", {})["defaultAuthorizationPolicy"] = {"allowedApplications": ["'$CLIENT_ID'"]}
print(json.dumps({"properties": d["properties"]}))' > /tmp/auth.json
az rest --method put --url "$U" --body @/tmp/auth.json && rm /tmp/auth.json
```

Hecho el 2026-12-13 (secreto `container-apps-neu`, caduca el 2027-12-13). Sin sesión, `/` redirige al
login de Microsoft y `/api/clientes` devuelve 401, igual que la web app.

La asignación obligatoria de usuarios vive en la aplicación empresarial y vale para las dos direcciones
(sección 1.6). Comprobación: quickstart S11 (T079).

### 5.10 Copia y verificación (T081 y el corte)

La copia y la verificación ya se hicieron; el orden seguido está en
`specs/009-postgresql-container-migration/records/cutover-plan.md`. La herramienta de copia desde
SQL Server (`server/db/tools/`) y el paquete `mssql` se retiraron en la spec 011, así que la vuelta
atrás con `verify` ya no está disponible.

### 5.11 Publicar una versión y volver atrás

Desde la spec 012 esto lo hace solo el job `desplegar` al fusionar en `main` (5.14); estos pasos quedan para
publicar a mano o volver atrás.

```bash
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

GitHub entra en Azure con OIDC: no hay contraseñas ni claves guardadas. La identidad solo acepta tokens de
ejecuciones de `main` de este repositorio. No tiene permisos directos sobre la base de datos, pero decide qué
ejecutan la app y el job de operaciones (que entra como propietario de la base): quien pueda fusionar en `main`
puede llegar a los datos. Con las variables de 5.1:

```bash
DEPLOY_ID=azu-umi-consent-deploy-np-01
az identity create -g $RG -n $DEPLOY_ID -l $LOC
az identity federated-credential create -g $RG --identity-name $DEPLOY_ID --name github-main \
  --issuer https://token.actions.githubusercontent.com \
  --subject repo:jcmendez-guerrero/consent-app:ref:refs/heads/main \
  --audiences api://AzureADTokenExchange

DEPLOY_OBJ=$(az identity show -g $RG -n $DEPLOY_ID --query principalId -o tsv)
ACR_RES=$(az acr show --name $ACR --query id -o tsv)
APP_RES=$(az containerapp show -g $RG -n $APP --query id -o tsv)
JOB_RES=$(az containerapp job show -g $RG -n $JOB --query id -o tsv)
asignar() {
  az role assignment create --assignee-object-id $DEPLOY_OBJ --assignee-principal-type ServicePrincipal \
    --role "$1" --scope "$2" -o none
}
asignar "Container Registry Tasks Contributor" $ACR_RES   # az acr build
asignar AcrPush $ACR_RES                                  # la tarea sube la imagen
asignar Contributor $APP_RES                              # solo la container app
asignar Contributor $JOB_RES                              # solo el job de operaciones
asignar "Managed Identity Operator" $APP_ID_RES           # Azure revalida las identidades en cada update
asignar "Managed Identity Operator" $JOB_ID_RES

# Identificadores, no secretos: van como variables del repositorio
gh variable set AZURE_CLIENT_ID --body "$(az identity show -g $RG -n $DEPLOY_ID --query clientId -o tsv)"
gh variable set AZURE_TENANT_ID --body "$(az account show --query tenantId -o tsv)"
gh variable set AZURE_SUBSCRIPTION_ID --body "$(az account show --query id -o tsv)"
```

Por comprobar al hacerlo (research R-03 de la spec 012): si el registro usa permisos ABAC por repositorio,
cambia `AcrPush` por `Container Registry Repository Writer` sobre el repositorio `consent-app`; si la
primera ejecución actualiza la app y el job sin `Managed Identity Operator`, quita esas dos asignaciones.
Comprobación: quickstart V1 de la spec 012. Anota aquí la fecha y lo que hubo que cambiar.

#### Si falla

- Antes del paso 3 (build, login o migración): producción no ha cambiado. Corrige y vuelve a ejecutar el
  job desde GitHub, o publica a mano con 5.11.
- `revertido`: producción vuelve a tener la imagen anterior. Mira los registros de la revisión fallida
  (`az containerapp logs show`) y corrige con un PR nuevo.
- `revertir falló: seguir 5.11`: vuelve a la etiqueta anterior a mano con 5.11.
