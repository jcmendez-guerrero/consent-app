// Container app, inicio de sesión y job de operaciones en un entorno de Container Apps que ya existe (spec 014).
// Se despliega una sola vez: volver a lanzarlo dejaría la app privada y cambiaría su secreto (DEPLOYMENT.md 5.8).
param location string
@description('ID de recurso del entorno existente.')
param environmentId string
param appName string
@maxLength(32)
param jobName string
@description('Referencia completa de la imagen, con etiqueta.')
param image string
param registryServer string
param appIdentityId string
param jobIdentityId string
@description('Variables de la app, con el formato de Container Apps (name y value o secretRef).')
param appEnv array
param jobEnv array
@description('URI del secreto de SiWeb360 en Key Vault, nunca su valor.')
param crmSecretUri string
param authClientId string
param authIssuer string
@secure()
param authClientSecret string

var authSecretName = 'microsoft-provider-authentication-secret'

resource app 'Microsoft.App/containerApps@2024-03-01' = {
  name: appName
  location: location
  identity: {
    type: 'UserAssigned'
    userAssignedIdentities: { '${appIdentityId}': {} }
  }
  properties: {
    environmentId: environmentId
    workloadProfileName: 'Consumption'
    configuration: {
      activeRevisionsMode: 'Single'
      ingress: {
        // Privada hasta comprobar authConfig: el servidor confía en que la plataforma exige la sesión.
        external: false
        targetPort: 8080
        transport: 'auto'
        allowInsecure: false
      }
      registries: [{ server: registryServer, identity: appIdentityId }]
      secrets: [
        { name: 'siweb360-api-key', keyVaultUrl: crmSecretUri, identity: appIdentityId }
        { name: authSecretName, value: authClientSecret }
      ]
    }
    template: {
      containers: [
        {
          name: appName
          image: image
          resources: { cpu: json('0.5'), memory: '1Gi' }
          env: appEnv
        }
      ]
      scale: { minReplicas: 1, maxReplicas: 1 }
    }
  }
}

resource auth 'Microsoft.App/containerApps/authConfigs@2024-03-01' = {
  parent: app
  name: 'current'
  properties: {
    platform: { enabled: true }
    globalValidation: {
      unauthenticatedClientAction: 'RedirectToLoginPage'
      redirectToProvider: 'azureactivedirectory'
    }
    identityProviders: {
      azureActiveDirectory: {
        registration: {
          clientId: authClientId
          clientSecretSettingName: authSecretName
          openIdIssuer: authIssuer
        }
        validation: {
          allowedAudiences: ['api://${authClientId}']
          defaultAuthorizationPolicy: { allowedApplications: [authClientId] }
        }
      }
    }
  }
}

resource job 'Microsoft.App/jobs@2024-03-01' = {
  name: jobName
  location: location
  identity: {
    type: 'UserAssigned'
    userAssignedIdentities: { '${jobIdentityId}': {} }
  }
  properties: {
    environmentId: environmentId
    workloadProfileName: 'Consumption'
    configuration: {
      triggerType: 'Manual'
      manualTriggerConfig: { parallelism: 1, replicaCompletionCount: 1 }
      replicaRetryLimit: 0
      replicaTimeout: 1800
      registries: [{ server: registryServer, identity: jobIdentityId }]
    }
    template: {
      containers: [
        {
          name: jobName
          image: image
          command: ['node']
          args: ['server/db/migrate.js']
          resources: { cpu: json('0.5'), memory: '1Gi' }
          env: jobEnv
        }
      ]
    }
  }
}
