// Copia única de Azure SQL a PostgreSQL y su verificación (contracts/data-copy-cli.md).
// Solo lee de SQL Server. Nunca imprime valores de filas. Se borra al retirar la base antigua.
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getPool } from "../pool.js";
import { TABLES, compararTablas, soloFecha } from "./canonical.js";

// Errores propios: su texto no lleva datos y se puede mostrar entero.
class ErrorDeUso extends Error {}

const exigir = (nombre) => {
  if (!process.env[nombre]) {
    throw new ErrorDeUso(`Falta la variable de entorno ${nombre}`);
  }
  return process.env[nombre];
};

function comprobarDestino() {
  const destino = exigir("PG_HOST");
  const permitidos = exigir("TARGET_HOST_ALLOW")
    .split(",")
    .map((h) => h.trim());
  if (!permitidos.includes(destino)) {
    throw new ErrorDeUso(`PG_HOST=${destino} no está en TARGET_HOST_ALLOW`);
  }
  if (destino.endsWith(".database.windows.net")) {
    throw new ErrorDeUso("El destino no puede ser un servidor SQL de Azure");
  }
}

// readSource(tabla) y readTarget(tabla) devuelven las filas de una tabla.
// shortcut: cada tabla entera en memoria; basta para una tienda, paginar si pasa de cientos de MB.
export async function copyTables(readSource, client) {
  for (const { name } of TABLES) {
    const r = await client.query(`SELECT 1 FROM ${name} LIMIT 1`);
    if (r.rows.length) {
      throw new ErrorDeUso(`El destino no está vacío (tabla ${name})`);
    }
  }
  const recuentos = [];
  await client.query("BEGIN");
  let tabla;
  try {
    for (const { name, columns } of TABLES) {
      tabla = name;
      const filas = await readSource(name);
      const nombres = columns.map(([c]) => c);
      const insert = `INSERT INTO ${name} (${nombres.join(", ")}) VALUES (${nombres
        .map((_, i) => `$${i + 1}`)
        .join(", ")})`;
      for (const fila of filas) {
        await client.query(
          insert,
          columns.map(([c, tipo]) =>
            tipo === "d" ? soloFecha(fila[c]) : fila[c],
          ),
        );
      }
      recuentos.push({ name, rows: filas.length });
    }
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    err.tabla = tabla;
    throw err;
  }
  return recuentos;
}

export async function verifyTables(readSource, readTarget) {
  const tables = [];
  for (const { name } of TABLES) {
    tables.push(
      compararTablas(name, await readSource(name), await readTarget(name)),
    );
  }
  return tables;
}

// Altas posteriores a un instante, para rehacerlas si se vuelve atrás (FR-018).
export async function createdSince(client, desde) {
  const altas = {};
  for (const name of ["clientes", "mascotas", "consentimientos", "visitas"]) {
    const r = await client.query(
      `SELECT id, creado_en FROM ${name} WHERE creado_en > $1 ORDER BY creado_en`,
      [desde],
    );
    altas[name] = r.rows;
  }
  return altas;
}

async function abrirOrigen() {
  const { default: mssql } = await import("mssql");
  const pool = await mssql.connect({
    server: exigir("SRC_SQL_SERVER"),
    database: exigir("SRC_SQL_DATABASE"),
    connectionTimeout: 60000,
    requestTimeout: 120000,
    options: { encrypt: true, trustServerCertificate: false },
    authentication: { type: "azure-active-directory-default", options: {} },
  });
  return {
    leer: async (tabla) =>
      (await pool.request().query(`SELECT * FROM dbo.${tabla}`)).recordset,
    cerrar: () => pool.close(),
  };
}

async function main([orden, ...args]) {
  const desde = args.includes("--since")
    ? new Date(args[args.indexOf("--since") + 1])
    : null;
  if (!["copy", "verify"].includes(orden) || Number.isNaN(desde?.getTime())) {
    throw new ErrorDeUso(
      "Uso: copy-from-sqlserver.js copy | verify [--since <instante ISO-8601>] [--json]",
    );
  }
  comprobarDestino();
  const db = await getPool();
  const client = await db.connect();
  let origen;
  try {
    if (desde) {
      console.log(JSON.stringify(await createdSince(client, desde), null, 2));
      return 0;
    }
    origen = await abrirOrigen();
    if (orden === "copy") {
      for (const { name, rows } of await copyTables(origen.leer, client)) {
        console.log(`${name}: ${rows} filas copiadas`);
      }
      return 0;
    }

    const startedAt = new Date().toISOString();
    const tables = await verifyTables(
      origen.leer,
      async (tabla) => (await client.query(`SELECT * FROM ${tabla}`)).rows,
    );
    const informe = {
      runId: startedAt.replace(/[:.]/g, "-"),
      startedAt,
      source: `${process.env.SRC_SQL_SERVER}/${process.env.SRC_SQL_DATABASE}`,
      target: `${process.env.PG_HOST}/${process.env.PG_DATABASE}`,
      tables,
      ok: tables.every((t) => t.ok),
    };
    const dir = process.env.REPORT_DIR || "./migration-reports";
    mkdirSync(dir, { recursive: true });
    const fichero = path.join(dir, `verify-${informe.runId}.json`);
    writeFileSync(fichero, JSON.stringify(informe, null, 2));
    if (args.includes("--json")) {
      console.log(JSON.stringify(informe, null, 2));
    } else {
      for (const t of tables) {
        console.log(
          t.ok
            ? `OK       ${t.name} (${t.targetCount})`
            : `MISMATCH ${t.name} origen=${t.sourceCount} destino=${t.targetCount} ids=${t.mismatches.join(",")}`,
        );
      }
    }
    console.error(`Informe: ${fichero}`);
    return informe.ok ? 0 : 2;
  } finally {
    client.release();
    await db.end();
    await origen?.cerrar();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then(
    (codigo) => process.exit(codigo),
    (err) => {
      // De un error de datos solo nombre, código y tabla: su texto puede citar valores.
      const conTexto =
        err instanceof ErrorDeUso ||
        err.name === "ConnectionError" ||
        err.statusCode === 503;
      console.error(
        "Error:",
        conTexto
          ? err.message
          : {
              name: err.name,
              code: err.code,
              constraint: err.constraint,
              tabla: err.tabla,
            },
      );
      process.exit(1);
    },
  );
}
