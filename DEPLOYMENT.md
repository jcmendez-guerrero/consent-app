# Despliegue en Azure — DermoSpa (Mundo Mascotix)

Instrucciones para desplegar y mantener la app en Azure App Service con Azure SQL
Database. Reflejan exactamente el despliegue ya realizado en el entorno actual.

> **Migración a PostgreSQL en curso (spec 009).** El código de esta rama solo funciona con PostgreSQL.
> No lo despliegues en producción antes del corte (sección 5): con la configuración `SQL_*` actual la
> app dejaría de funcionar. La versión que corresponde a Azure SQL es la etiqueta git `pre-postgres`.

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

La app pasa de esta web app con Azure SQL a una container app con PostgreSQL, creadas en paralelo en el
mismo grupo de recursos y la misma VNet. La storage account se conserva. Plan completo, corte y vuelta
atrás: `specs/009-postgresql-container-migration/` (`plan.md` y `records/cutover-plan.md`).

No ejecutes nada de esta sección sin la proyección de coste aprobada (T006) y la decisión confirmada
(T053): crea recursos de pago. Nada de aquí modifica la web app, la base SQL ni la storage account,
salvo los pasos marcados (lectura del job en SQL, y la red de la storage account si hace falta).

Los bloques son de **bash**. Se ejecutan desde la raíz del repositorio con `az login` de una cuenta con
permisos sobre los dos grupos de recursos. Si tienes varias sesiones de Azure CLI, exporta antes el
`AZURE_CONFIG_DIR` de la del tenant de la app.

### 5.1 Nombres

Propuestos según la convención actual; si la landing zone exige otros, cámbialos aquí antes de crear
nada (FR-021).

```bash
RG=azu-rg-app-consent-np-01
RGNET=azu-rg-vnet-np-01
VNET=azu-vnet-np-01
LOC=spaincentral
SUB=$(az account show --query id -o tsv)
NETRG=/subscriptions/$SUB/resourceGroups/$RGNET/providers/Microsoft.Network
NET=$NETRG/virtualNetworks/$VNET

SNET_PG=snet-psql-consent-np-01        # /28 o mayor
SNET_CAE=snet-cae-consent-np-01        # /27 o mayor; fija al crear el entorno
PG=azu-psql-consent-np-01
PGHOST=$PG.postgres.database.azure.com
LAW=azu-law-consent-np-01
ENV=azu-cae-consent-np-01
ACR=azuacrconsentnp01                  # solo minúsculas y números
APP=azu-ca-consent-np-01
JOB=azu-caj-consent-ops-np-01          # menos de 32 caracteres
JOB_ID=azu-id-consent-ops-np-01        # identidad nueva del job
APP_ID=<identidad asignada por usuario que ya usa la web app para el Blob>
```

`APP_ID` sale de `az webapp identity show --name dermospa-mundo-mascotix --resource-group $RG`
(`userAssignedIdentities`: el nombre es el final del id).

### 5.2 Red (T075, T076)

```bash
# Rangos libres de la VNet; evita 100.100.0.0/17, 100.100.128.0/19, 100.100.160.0/19 y
# 100.100.192.0/19, reservados por Container Apps.
az network vnet subnet create --resource-group $RGNET --vnet-name $VNET --name $SNET_PG \
  --address-prefixes <CIDR_/28> --delegations Microsoft.DBforPostgreSQL/flexibleServers
az network vnet subnet create --resource-group $RGNET --vnet-name $VNET --name $SNET_CAE \
  --address-prefixes <CIDR_/27> --delegations Microsoft.App/environments
```

Storage account (T075). Anota el resultado en `records/hosting-decision.md`:

```bash
az storage account show --name azusaappconsentnp01 --query "{publico:publicNetworkAccess, \
  defecto:networkRuleSet.defaultAction, subredes:networkRuleSet.virtualNetworkRules[].virtualNetworkResourceId, \
  privados:privateEndpointConnections[].name}"
```

- Acceso público abierto (`defecto` = `Allow`) o con endpoint privado: no hay que hacer nada.
- `defecto` = `Deny` sin endpoint privado: añade la subred del entorno, y nada más:

```bash
az network vnet subnet update --resource-group $RGNET --vnet-name $VNET --name $SNET_CAE \
  --service-endpoints Microsoft.Storage
az storage account network-rule add --account-name azusaappconsentnp01 --subnet $NET/subnets/$SNET_CAE
```

### 5.3 PostgreSQL (T076)

```bash
# Solo Entra ID y sin acceso público. Retención: la actual de SQL (T004), nunca menos de 7 días.
az postgres flexible-server create --resource-group $RG --name $PG --location $LOC \
  --tier Burstable --sku-name Standard_B1ms --version 17 --storage-size 32 \
  --backup-retention <DIAS> \
  --microsoft-entra-auth Enabled --password-auth Disabled \
  --subnet $NET/subnets/$SNET_PG \
  --private-dns-zone $NETRG/privateDnsZones/$PG.private.postgres.database.azure.com
az postgres flexible-server db create --resource-group $RG --server-name $PG --database-name consent

# Tu cuenta como administradora de Entra ID (para emergencias; el trabajo lo hace el job)
az postgres flexible-server microsoft-entra-admin create --resource-group $RG --server-name $PG \
  --display-name "$(az ad signed-in-user show --query userPrincipalName -o tsv)" \
  --object-id "$(az ad signed-in-user show --query id -o tsv)" --type User
```

TLS obligatorio es el valor por defecto (`require_secure_transport = ON`): no lo cambies.

### 5.4 Registros, entorno, registro de contenedores e identidades (T076)

```bash
az monitor log-analytics workspace create --resource-group $RG --name $LAW --location $LOC \
  --retention-time 30
LAW_CID=$(az monitor log-analytics workspace show -g $RG -n $LAW --query customerId -o tsv)
LAW_KEY=$(az monitor log-analytics workspace get-shared-keys -g $RG -n $LAW --query primarySharedKey -o tsv)

az containerapp env create --resource-group $RG --name $ENV --location $LOC --enable-workload-profiles \
  --infrastructure-subnet-resource-id $NET/subnets/$SNET_CAE \
  --logs-destination log-analytics --logs-workspace-id $LAW_CID --logs-workspace-key "$LAW_KEY"
unset LAW_KEY

az acr create --resource-group $RG --name $ACR --sku Basic --admin-enabled false --location $LOC
az identity create --resource-group $RG --name $JOB_ID --location $LOC

ACR_RES=$(az acr show --name $ACR --query id -o tsv)
APP_ID_RES=$(az identity show -g $RG -n $APP_ID --query id -o tsv)
APP_ID_CLIENT=$(az identity show -g $RG -n $APP_ID --query clientId -o tsv)
APP_ID_OBJ=$(az identity show -g $RG -n $APP_ID --query principalId -o tsv)
JOB_ID_RES=$(az identity show -g $RG -n $JOB_ID --query id -o tsv)
JOB_ID_CLIENT=$(az identity show -g $RG -n $JOB_ID --query clientId -o tsv)
JOB_ID_OBJ=$(az identity show -g $RG -n $JOB_ID --query principalId -o tsv)

for OBJ in $APP_ID_OBJ $JOB_ID_OBJ; do
  az role assignment create --assignee-object-id $OBJ --assignee-principal-type ServicePrincipal \
    --role AcrPull --scope $ACR_RES
done

# La identidad del job es la segunda administradora de Entra ID: aplica migraciones y crea el login de
# la app. Se borra en la retirada.
az postgres flexible-server microsoft-entra-admin create --resource-group $RG --server-name $PG \
  --display-name $JOB_ID --object-id $JOB_ID_OBJ --type ServicePrincipal
```

Si la identidad de la app (`APP_ID`) está en otro grupo de recursos, usa ese grupo en sus `az identity
show`.

### 5.5 Imagen (T077, y cada publicación)

```bash
TAG=$(git rev-parse --short HEAD)   # árbol limpio: la etiqueta debe ser el commit
az acr build --registry $ACR --image consent-app:$TAG .
IMAGE=$ACR.azurecr.io/consent-app:$TAG
```

`.dockerignore` deja fuera `.env*`, `.git`, `specs` y los informes de la copia.

### 5.6 Job de operaciones (T077)

Corre dentro de la red con la misma imagen: migraciones, login de la app, copia y verificación.

```bash
az containerapp job create --resource-group $RG --name $JOB --environment $ENV \
  --trigger-type Manual --parallelism 1 --replica-retry-limit 0 --replica-timeout 1800 \
  --image $IMAGE --registry-server $ACR.azurecr.io --registry-identity $JOB_ID_RES \
  --mi-user-assigned $JOB_ID_RES --cpu 0.5 --memory 1.0Gi \
  --command node --args server/db/migrate.js \
  --env-vars PG_HOST=$PGHOST PG_DATABASE=consent PG_USER=$JOB_ID AZURE_CLIENT_ID=$JOB_ID_CLIENT \
    APP_ROLE=$APP_ID TARGET_HOST_ALLOW=$PGHOST REPORT_DIR=/tmp/migration-reports \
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

Primeras ejecuciones, en este orden y con el mismo job: solo quien crea `consent_app` puede concederlo.

```bash
job_run server/db/migrate.js                    # 0001 y 0002
job_run server/db/tools/create-app-login.js     # login de APP_ID, miembro de consent_app
```

Espera a que cada ejecución termine antes de lanzar la siguiente. Una ejecución que sale con código
distinto de 0 queda como fallida: `verify` sale con 2 si hay diferencias. Vaciar la base tras el ensayo
(FR-015):

```bash
az postgres flexible-server db delete --resource-group $RG --server-name $PG --database-name consent --yes
az postgres flexible-server db create --resource-group $RG --server-name $PG --database-name consent
job_run server/db/migrate.js
job_run server/db/tools/create-app-login.js
```

### 5.7 Lectura de la base SQL antigua para el job (T080)

En el portal, **SQL database `azu-sql-consent-app-01` → Query editor**, con la cuenta administradora de
Entra ID del servidor SQL (sustituye el nombre si `JOB_ID` es otro):

```sql
CREATE USER [azu-id-consent-ops-np-01] FROM EXTERNAL PROVIDER;
ALTER ROLE db_datareader ADD MEMBER [azu-id-consent-ops-np-01];
```

Es el único cambio en la base antigua; desaparece con ella en la retirada.

### 5.8 Container app (T078)

Valores que se copian de la web app (sin mostrarlos en pantalla):

```bash
OLD=dermospa-mundo-mascotix
BLOB_CONTAINER=$(az webapp config appsettings list -n $OLD -g $RG \
  --query "[?name=='BLOB_CONTAINER_NAME'].value" -o tsv)
SIWEB=$(az webapp config appsettings list -n $OLD -g $RG --query "[?name=='SIWEB360_API_KEY'].value" -o tsv)

az containerapp create --resource-group $RG --name $APP --environment $ENV \
  --image $IMAGE --registry-server $ACR.azurecr.io --registry-identity $APP_ID_RES \
  --user-assigned $APP_ID_RES \
  --ingress external --target-port 8080 \
  --revisions-mode single --min-replicas 1 --max-replicas 1 --cpu 0.5 --memory 1.0Gi \
  --secrets siweb360-api-key="$SIWEB" \
  --env-vars PG_HOST=$PGHOST PG_DATABASE=consent PG_USER=$APP_ID \
    AZURE_CLIENT_ID=$APP_ID_CLIENT MANAGED_IDENTITY_CLIENT_ID=$APP_ID_CLIENT \
    BLOB_CONTAINER_NAME=${BLOB_CONTAINER:-consentimientos} SIWEB360_API_KEY=secretref:siweb360-api-key
unset SIWEB

APP_FQDN=$(az containerapp show -g $RG -n $APP --query properties.configuration.ingress.fqdn -o tsv)
```

Si la web app no tiene `SIWEB360_API_KEY`, quita el secreto y esa variable. Ninguna variable lleva
contraseñas de base de datos (FR-008).

### 5.9 Inicio de sesión (T078)

Primero, lo que hay hoy. Anota en `records/rehearsal-report.md`
`globalValidation.unauthenticatedClientAction`, `globalValidation.excludedPaths` y, de
`identityProviders.azureActiveDirectory.registration`, `clientId` y `openIdIssuer`:

```bash
az webapp auth show --name dermospa-mundo-mascotix --resource-group $RG
```

Después, lo mismo en la container app:

```bash
CLIENT_ID=<clientId anotado>
ISSUER=<openIdIssuer anotado>

# URI de redirección nueva, conservando las actuales
URIS=$(az ad app show --id $CLIENT_ID --query "web.redirectUris" -o tsv)
az ad app update --id $CLIENT_ID --web-redirect-uris $URIS https://$APP_FQDN/.auth/login/aad/callback

# Secreto propio de Container Apps; anota su caducidad. Se guarda como secreto, no como variable.
SECRETO=$(az ad app credential reset --id $CLIENT_ID --append --display-name container-apps \
  --years 1 --query password -o tsv)
az containerapp auth microsoft update --resource-group $RG --name $APP \
  --client-id $CLIENT_ID --client-secret "$SECRETO" --issuer $ISSUER --yes
unset SECRETO

# La misma acción y las mismas rutas excluidas que la web app. Con RedirectToLoginPage añade
# --redirect-provider azureactivedirectory; sin rutas excluidas, quita --excluded-paths.
az containerapp auth update --resource-group $RG --name $APP --enabled true \
  --action <ACCION_ANOTADA> --excluded-paths <RUTAS_ANOTADAS>
```

La asignación obligatoria de usuarios vive en la aplicación empresarial y vale para las dos direcciones
(sección 1.6). Comprobación: quickstart S11 (T079).

### 5.10 Copia y verificación (T081 y el corte)

Siempre fuera del horario de la tienda. Antes de copiar, desactiva la revisión para que su limpieza no
toque filas; en el corte real, sigue el orden de `records/cutover-plan.md`.

```bash
REV=$(az containerapp revision list -g $RG -n $APP --query "[?properties.active].name" -o tsv)
az containerapp revision deactivate --resource-group $RG --name $APP --revision $REV

job_run server/db/tools/copy-from-sqlserver.js copy           # el destino debe estar vacío
job_run server/db/tools/copy-from-sqlserver.js verify --json  # 0 = igual, 2 = diferencias

az containerapp revision activate --resource-group $RG --name $APP --revision $REV
```

Vuelta atrás: `verify --json` completo (lista lo creado, cambiado o borrado desde el corte) y
`verify --since <instante de corte>`; pasos en `records/cutover-plan.md`.

### 5.11 Publicar una versión y volver atrás

```bash
TAG=$(git rev-parse --short HEAD)
az acr build --registry $ACR --image consent-app:$TAG .
IMAGE=$ACR.azurecr.io/consent-app:$TAG
job_run server/db/migrate.js       # solo si la versión trae migraciones nuevas
az containerapp update --resource-group $RG --name $APP --image $IMAGE

# Volver: la etiqueta anterior
az acr repository show-tags --name $ACR --repository consent-app --orderby time_desc -o tsv
az containerapp update --resource-group $RG --name $APP --image $ACR.azurecr.io/consent-app:<ETIQUETA_ANTERIOR>

# Registros en vivo
az containerapp logs show --resource-group $RG --name $APP --follow
```

Una migración ya aplicada no se deshace al volver a la imagen anterior: las migraciones solo añaden.

### 5.12 Prueba de restauración (T084)

Elige un instante justo después de la copia del ensayo (T081), antes de probar flujos en la app nueva:

```bash
az postgres flexible-server restore --resource-group $RG --name $PG-restaurado --source-server $PG \
  --restore-time <INSTANTE_UTC_ISO8601> --subnet $NET/subnets/$SNET_PG \
  --private-dns-zone $NETRG/privateDnsZones/$PG.private.postgres.database.azure.com
```

Para comparar, ejecuta el job con `PG_HOST` y `TARGET_HOST_ALLOW` apuntando al restaurado y `verify`:
los recuentos `destino=` deben coincidir con los del informe del ensayo. Después vuelve a poner
`PG_HOST` y `TARGET_HOST_ALLOW` del servidor real (`az containerapp job update --set-env-vars`) y
borra el servidor restaurado.

### 5.13 Retirada (T092)

Tras los 7 días de aceptación, según la lista de `records/cutover-plan.md`: recurso a recurso, nunca el
grupo. Después se quitan de este documento las secciones de App Service y SQL (T063).
