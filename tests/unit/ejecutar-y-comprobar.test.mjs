import test from "node:test";
import assert from "node:assert/strict";
import { ejecutarYComprobar } from "../../src/lib/ejecutarYComprobar.js";

const falla = async () => {
  throw new Error("sin respuesta");
};
const borrada = (db) => !db.clientes.some((c) => c.id === "cli_1");

// Lo que responde el servidor al recargar; null = sin conexión.
function servidor(t, clientes) {
  return t.mock.method(globalThis, "fetch", async (url) => {
    if (!clientes) throw new Error("sin conexión");
    return {
      ok: true,
      json: async () => (url === "/api/clientes" ? clientes : []),
    };
  });
}

test("si la acción termina bien, no recarga", async (t) => {
  const fetch = servidor(t, []);
  assert.equal(await ejecutarYComprobar(async () => {}, borrada), true);
  assert.equal(fetch.mock.callCount(), 0);
});

test("si falla pero los datos muestran que se hizo, cuenta como hecha", async (t) => {
  servidor(t, []);
  assert.equal(await ejecutarYComprobar(falla, borrada), true);
});

test("si falla y los datos muestran que no se hizo, da el error original", async (t) => {
  servidor(t, [{ id: "cli_1" }]);
  await assert.rejects(ejecutarYComprobar(falla, borrada), /sin respuesta/);
});

test("si falla y no se puede recargar, el resultado es desconocido", async (t) => {
  servidor(t, null);
  assert.equal(await ejecutarYComprobar(falla, borrada), false);
});
