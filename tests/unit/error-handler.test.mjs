import test from "node:test";
import assert from "node:assert/strict";
import console from "node:console";
import { format } from "node:util";
import { errorHandler } from "../../server/middleware/errorHandler.js";

// DNI inventado: lo único que importa es que no salga ni en la respuesta ni en el registro.
const DNI = "X0000000T";

function llamar(err) {
  const res = {
    headersSent: false,
    status(c) {
      this.codigo = c;
      return this;
    },
    json(b) {
      this.cuerpo = b;
      return this;
    },
  };
  const req = { method: "PUT", route: { path: "/:id" } };
  const registrado = [];
  const original = console.error;
  console.error = (...args) => registrado.push(format(...args));
  try {
    errorHandler(err, req, res, () => {});
  } finally {
    console.error = original;
  }
  return { res, registrado: registrado.join("\n") };
}

test("un error de base de datos no devuelve ni registra su texto", () => {
  const err = Object.assign(
    new Error(`Key (upper(dni_nie))=(${DNI}) already exists.`),
    { esBaseDeDatos: true, code: "23505" },
  );
  const { res, registrado } = llamar(err);
  assert.equal(res.codigo, 500);
  assert.ok(!JSON.stringify(res.cuerpo).includes(DNI));
  assert.ok(!registrado.includes(DNI));
  assert.ok(registrado.includes("23505"));
});

test("un error de conexión de base de datos responde 503", () => {
  const err = Object.assign(new Error(`host caído ${DNI}`), {
    esBaseDeDatos: true,
    statusCode: 503,
    code: "ECONNREFUSED",
  });
  const { res } = llamar(err);
  assert.equal(res.codigo, 503);
  assert.ok(!JSON.stringify(res.cuerpo).includes(DNI));
});
