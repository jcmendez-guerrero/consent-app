// Se borra junto con la herramienta de copia (T064).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { URL } from "node:url";
import {
  TABLES,
  canonicalRow,
  compararTablas,
} from "../../server/db/tools/canonical.js";

const tabla = (nombre) => TABLES.find((t) => t.name === nombre);

test("la herramienta copia exactamente las columnas del esquema", () => {
  const sql = readFileSync(
    new URL("../../server/db/migrations/0001_baseline.sql", import.meta.url),
    "utf8",
  );
  const tipos = { timestamptz: "i", date: "d", boolean: "b", integer: "n" };
  const esquema = [
    ...sql.matchAll(/^CREATE TABLE (\w+) \(\n([\s\S]*?)\n\);/gm),
  ].map(([, name, cuerpo]) => ({
    name,
    columns: [
      ...cuerpo.matchAll(/^ {4}([a-z_]+) +([a-z]+)(?:\(\d+, (\d+)\))?/gm),
    ].map(([, col, tipo, escala]) => [col, escala ?? tipos[tipo] ?? "t"]),
  }));
  assert.deepEqual(
    TABLES.map((t) => ({ name: t.name, columns: t.columns })),
    esquema,
  );
});

test("la misma fila leída de SQL Server y de PostgreSQL da la misma cadena", () => {
  const comun = {
    id: "vis_1",
    mascota_id: "mas_1",
    estado: "ingresada",
    creado_en: new Date("2026-03-29T10:00:00.123Z"),
    autoriza_fotos_redes: false,
    precio: 12.5,
  };
  // mssql entrega DATE como Date a medianoche UTC; pg, como texto.
  const origen = canonicalRow("visitas", {
    ...comun,
    fecha: new Date("2026-03-29T00:00:00.000Z"),
  });
  const destino = canonicalRow("visitas", { ...comun, fecha: "2026-03-29" });
  assert.equal(origen, destino);
  assert.ok(origen.includes("\u001f12.50\u001f"), "escala fija");
});

test("NULL no es lo mismo que la cadena vacía", () => {
  assert.notEqual(
    canonicalRow("clientes", { id: "c", email: null }),
    canonicalRow("clientes", { id: "c", email: "" }),
  );
});

test("compararTablas devuelve solo ids distintos, ausentes o sobrantes", () => {
  const fila = (id, email) => ({ id, email });
  const r = compararTablas(
    tabla("clientes").name,
    [fila("a", "1"), fila("b", "2"), fila("c", "3")],
    [fila("a", "1"), fila("b", "x"), fila("d", "4")],
  );
  assert.deepEqual(r, {
    name: "clientes",
    sourceCount: 3,
    targetCount: 3,
    mismatches: ["b", "c", "d"],
    ok: false,
  });
});
