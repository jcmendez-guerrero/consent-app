// Temporal (spec 009, se borra en T064). Crea el login de Entra ID de la identidad de la app y lo
// hace miembro de consent_app (migración 0002). Lo ejecuta el job de operaciones con su identidad,
// la misma que aplicó las migraciones: solo quien creó consent_app puede concederlo.
// Uso: APP_ROLE=<nombre de la identidad> node server/db/tools/create-app-login.js
import pg from "pg";
import { configuracion } from "../pool.js";

const ROL_VALIDO = /^[A-Za-z0-9._-]{1,63}$/;

async function conectar(database) {
  const client = new pg.Client({ ...configuracion(), database });
  await client.connect();
  return client;
}

async function main() {
  const rol = process.env.APP_ROLE ?? "";
  if (!ROL_VALIDO.test(rol)) {
    throw new Error("APP_ROLE falta o no es un nombre de identidad válido");
  }

  // Los principales de Entra ID se crean desde la base `postgres` (Azure Database for PostgreSQL).
  const postgres = await conectar("postgres");
  try {
    const existe = await postgres.query(
      "SELECT 1 FROM pg_roles WHERE rolname = $1",
      [rol],
    );
    if (existe.rowCount === 0) {
      await postgres.query(
        "SELECT pgaadauth_create_principal($1, false, false)",
        [rol],
      );
      console.log(`login creado: ${rol}`);
    } else {
      console.log(`login ya existente: ${rol}`);
    }
  } finally {
    await postgres.end();
  }

  const app = await conectar(process.env.PG_DATABASE);
  try {
    await app.query(`GRANT consent_app TO ${app.escapeIdentifier(rol)}`);
    console.log(`consent_app concedido a: ${rol}`);
  } finally {
    await app.end();
  }
}

main().catch((err) => {
  // Aquí no hay datos personales: el mensaje solo puede citar nombres de roles.
  console.error("Error creando el login de la app:", {
    name: err.name,
    code: err.code,
    message: err.message,
  });
  process.exit(1);
});
