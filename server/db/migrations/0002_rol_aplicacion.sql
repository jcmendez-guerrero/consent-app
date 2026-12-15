-- Rol de grupo de la aplicación (spec 009, contracts/runtime-config.md "Database roles").
-- Solo datos: ni DDL ni acceso a __migrations. El login de cada entorno lo crea quien administra el
-- servidor y lo hace miembro de este rol (DEPLOYMENT.md, 5.3), así que aquí no hay nombres de entorno.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'consent_app') THEN
    CREATE ROLE consent_app NOLOGIN;
  END IF;
END
$$;

GRANT USAGE ON SCHEMA public TO consent_app;

GRANT SELECT, INSERT, UPDATE, DELETE ON
  clientes, mascotas, consentimientos, visitas, tratamientos,
  visita_contactos, visita_cargos, sesiones_firma
TO consent_app;

-- Solo cubre las tablas que cree el rol que ejecuta las migraciones (la identidad del job).
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO consent_app;
