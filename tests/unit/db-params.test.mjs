import test from "node:test";
import assert from "node:assert/strict";
import { toPgQuery, TYPE_PARSERS } from "../../server/db/params.js";

const params = (obj) => new Map(Object.entries(obj));

test("toPgQuery numera por orden de aparición y reutiliza el número de un nombre repetido", () => {
  const r = toPgQuery(
    "SELECT * FROM t WHERE b = @b AND a = @a OR c = @b",
    params({ a: 1, b: 2, sobra: 3 }),
  );
  assert.equal(r.text, "SELECT * FROM t WHERE b = $1 AND a = $2 OR c = $1");
  assert.deepEqual(r.values, [2, 1]);
});

test("toPgQuery no toca la arroba dentro de cadenas, identificadores ni comentarios", () => {
  const consulta = `SELECT 'a@b.es', 'it''s @x', "col@y" -- @comentario
    /* @bloque */ FROM t WHERE id = @id::varchar`;
  const r = toPgQuery(consulta, params({ id: "cli_1" }));
  assert.equal(r.text, consulta.replace("@id::", "$1::"));
  assert.deepEqual(r.values, ["cli_1"]);
});

test("toPgQuery pasa un array como un solo parámetro y conserva null", () => {
  const r = toPgQuery(
    "SELECT 1 WHERE id = ANY(@ids) AND x = @x",
    params({ ids: ["a", "b"], x: null }),
  );
  assert.deepEqual(r.values, [["a", "b"], null]);
});

test("toPgQuery falla nombrando el parámetro que falta, sin valores", () => {
  assert.throws(
    () => toPgQuery("SELECT @falta, @dni", params({ dni: "X1234567A" })),
    (err) =>
      err.message.includes("@falta") && !err.message.includes("X1234567A"),
  );
});

test("los tipos de PostgreSQL llegan como los entregaba SQL Server", () => {
  assert.equal(TYPE_PARSERS[1700]("12.50"), 12.5); // numeric
  assert.equal(TYPE_PARSERS[1082]("2026-03-29"), "2026-03-29"); // date, sin zona horaria
  assert.equal(TYPE_PARSERS[20]("7"), 7); // int8
});
