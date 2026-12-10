import pg from "pg";
import { DefaultAzureCredential } from "@azure/identity";
import { toPgQuery, TYPE_PARSERS } from "./params.js";

for (const [oid, parse] of Object.entries(TYPE_PARSERS)) {
  pg.types.setTypeParser(Number(oid), parse);
}
// Un Date de JavaScript viaja en UTC (como hacía mssql): si no, `pg` usa la zona local y una
// fecha sin hora podría cambiar de día.
pg.defaults.parseInputDatesAsUTC = true;

const TOKEN_SCOPE = "https://ossrdbms-aad.database.windows.net/.default";
const HOSTS_LOCALES = new Set(["localhost", "127.0.0.1"]);
const ERROR_CONEXION =
  /^(08|53|57P)|^E(CONNREFUSED|CONNRESET|TIMEDOUT|NOTFOUND|HOSTUNREACH|NETUNREACH|PIPE|AI_AGAIN)$/;

// Managed Identity en Azure; `az login` en local. La contraseña es una función: cada conexión
// nueva del pool pide un token vigente. También la usa tools/create-app-login.js.
export function configuracion() {
  const host = process.env.PG_HOST;
  if (!host) throw new Error("Falta la variable de entorno PG_HOST");
  const local = HOSTS_LOCALES.has(host);
  const config = {
    host,
    database: process.env.PG_DATABASE,
    user: process.env.PG_USER,
    ssl:
      local && process.env.PG_SSL === "false"
        ? false
        : { rejectUnauthorized: true },
    max: 5,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
    statement_timeout: 60000,
  };

  if (process.env.PG_AUTH_MODE === "password") {
    // Solo desarrollo local: la salida con contraseña no puede llegar a producción por error.
    if (!local) {
      throw new Error("PG_AUTH_MODE=password solo se admite en localhost");
    }
    config.password = process.env.PG_PASSWORD;
  } else {
    const credential = new DefaultAzureCredential({
      managedIdentityClientId: process.env.AZURE_CLIENT_ID,
    });
    config.password = async () =>
      (await credential.getToken(TOKEN_SCOPE)).token;
  }
  return config;
}

// Marca los errores del acceso a datos: errorHandler no enseña ni registra su texto, que puede
// citar valores (research R-13).
function errorDeBaseDeDatos(err, alConectar = false) {
  err.esBaseDeDatos = true;
  if (
    alConectar ||
    ERROR_CONEXION.test(err.code || "") ||
    /Connection terminated/i.test(err.message)
  ) {
    err.statusCode = 503;
  }
  return err;
}

// shortcut: interfaz al estilo de mssql (request().input().query()) para que las rutas solo
// cambien su SQL; se puede quitar cuando se vuelvan a tocar (plan.md, Complexity Tracking).
class Request {
  #destino;
  #params = new Map();

  constructor(destino) {
    this.#destino = destino;
  }

  // input(nombre, tipo, valor) o input(nombre, valor); PostgreSQL deduce el tipo.
  input(nombre, ...resto) {
    this.#params.set(nombre, resto.at(-1));
    return this;
  }

  async query(consulta) {
    const { text, values } = toPgQuery(consulta, this.#params);
    const r = await this.#destino.run(text, values);
    return { recordset: r.rows, rowsAffected: [r.rowCount ?? 0] };
  }
}

class Transaction {
  #db;
  #client = null;

  constructor(db) {
    this.#db = db;
  }

  async begin() {
    const client = await this.#db.connect();
    try {
      await client.query("BEGIN");
    } catch (err) {
      client.release(err);
      throw errorDeBaseDeDatos(err, true);
    }
    this.#client = client;
  }

  async run(text, values) {
    if (!this.#client) throw new Error("La transacción no está abierta");
    try {
      return await this.#client.query(text, values);
    } catch (err) {
      throw errorDeBaseDeDatos(err);
    }
  }

  async commit() {
    const r = await this.#terminar("COMMIT");
    // PostgreSQL responde ROLLBACK, sin error, al confirmar una transacción ya fallida.
    if (r.command === "ROLLBACK") {
      throw errorDeBaseDeDatos(new Error("La transacción se anuló"));
    }
  }

  // Sin transacción abierta no hay nada que deshacer.
  async rollback() {
    if (this.#client) await this.#terminar("ROLLBACK");
  }

  async #terminar(sentencia) {
    const client = this.#client;
    if (!client) throw new Error("La transacción no está abierta");
    this.#client = null;
    try {
      const r = await client.query(sentencia);
      client.release();
      return r;
    } catch (err) {
      client.release(err);
      throw errorDeBaseDeDatos(err);
    }
  }
}

class Database {
  #pg;

  constructor(config) {
    this.#pg = new pg.Pool(config);
    // Sin estos manejadores, una conexión caída (inactiva o entre dos sentencias) tumba el proceso.
    this.#pg.on("error", (err) =>
      console.error("[bd] conexión perdida", {
        name: err.name,
        code: err.code,
      }),
    );
    this.#pg.on("connect", (client) => client.on("error", () => {}));
  }

  request() {
    return new Request(this);
  }

  async connect() {
    try {
      return await this.#pg.connect();
    } catch (err) {
      throw errorDeBaseDeDatos(err, true);
    }
  }

  async run(text, values) {
    const client = await this.connect();
    try {
      const r = await client.query(text, values);
      client.release();
      return r;
    } catch (err) {
      client.release(err);
      throw errorDeBaseDeDatos(err);
    }
  }

  end() {
    return this.#pg.end();
  }
}

let db = null;

export async function getPool() {
  db ??= new Database(configuracion());
  return db;
}

// Los tipos son marcas inertes que conservan las llamadas `.input(nombre, sql.Tipo, valor)`.
const tipo = () => tipo;

export const sql = {
  NVarChar: tipo,
  VarChar: tipo,
  Char: tipo,
  Bit: tipo,
  Int: tipo,
  Date: tipo,
  DateTime2: tipo,
  Decimal: tipo,
  MAX: tipo,
  Transaction,
  Request,
};
