import test from "node:test";
import assert from "node:assert/strict";
import { buscar, filtrarClientes, normalizar } from "../../src/lib/buscar.js";

const ana = {
  id: "cli_1",
  nombre_apellidos: "Ana Méndez Núñez",
  dni_nie: "12.345.678-Z",
  telefono: "+34 600 111 222",
  email: "ana.mendez@example.test",
};
const luis = {
  id: "cli_2",
  nombre_apellidos: "Luis Prieto",
  dni_nie: "X1234567L",
  telefono: "611222333",
  email: null,
};
const toby = {
  id: "mas_1",
  cliente_id: "cli_1",
  nombre: "Toby",
  microchip: "941 000 000 000 001",
};
const luna = {
  id: "mas_2",
  cliente_id: "cli_2",
  nombre: "Luna",
  microchip: null,
};
const db = { clientes: [ana, luis], mascotas: [toby, luna] };

const ids = (consulta) =>
  buscar(db, consulta).map((r) => (r.mascota ?? r.cliente).id);

test("normalizar quita acentos, mayúsculas, espacios y signos", () => {
  assert.equal(normalizar(" Núñez-Ibáñez, Á. "), "nunezibaneza");
  assert.equal(normalizar(null), "");
});

test("encuentra por nombre sin acentos ni mayúsculas", () => {
  assert.deepEqual(ids("mendez"), ["cli_1"]);
  assert.deepEqual(ids("NÚÑEZ ana"), ["cli_1"]);
});

test("encuentra documento y teléfono guardados con signos o prefijo", () => {
  assert.deepEqual(ids("12345678"), ["cli_1"]);
  assert.deepEqual(ids("600111222"), ["cli_1"]);
  assert.deepEqual(ids("600 11"), ["cli_1"]);
});

test("un teléfono escrito con +34 o 0034 encuentra el guardado sin prefijo", () => {
  assert.deepEqual(ids("+34 611 222 333"), ["cli_2"]);
  assert.deepEqual(ids("0034611222333"), ["cli_2"]);
  assert.deepEqual(ids("0034600111222"), ["cli_1"]);
});

test("encuentra por correo y por microchip", () => {
  assert.deepEqual(ids("ana.mendez@example"), ["cli_1"]);
  assert.deepEqual(ids("941000000000001"), ["mas_1"]);
});

test("varias palabras pueden estar en campos distintos", () => {
  assert.deepEqual(ids("toby mendez"), ["mas_1"]);
  assert.deepEqual(ids("toby prieto"), []);
});

test("la mascota solo es un resultado si coincide su nombre o su microchip", () => {
  assert.deepEqual(buscar(db, "luna"), [
    { tipo: "mascota", cliente: luis, mascota: luna },
  ]);
  assert.deepEqual(buscar(db, "prieto"), [{ tipo: "cliente", cliente: luis }]);
});

test("menos de 2 caracteres útiles no da resultados ni filtra la lista", () => {
  for (const consulta of ["", "a", " - ", "á.", "+34 6".slice(0, 1)]) {
    assert.deepEqual(buscar(db, consulta), []);
    assert.deepEqual(filtrarClientes(db, consulta), db.clientes);
  }
});

test("filtrarClientes busca también en las mascotas", () => {
  assert.deepEqual(filtrarClientes(db, "toby"), [ana]);
  assert.deepEqual(filtrarClientes(db, "luis luna"), [luis]);
  assert.deepEqual(filtrarClientes(db, "nadie"), []);
});
