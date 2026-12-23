import { test } from "node:test";
import assert from "node:assert/strict";
import {
  guardarPreferencia,
  leerPreferencia,
  temaEnVigor,
} from "../../src/lib/preferencias.js";

test("el tema sigue el orden: firma, elección, dispositivo", () => {
  const tema = (esFirma, elegido, dispositivoOscuro) =>
    temaEnVigor({ esFirma, elegido, dispositivoOscuro });
  assert.equal(tema(true, "oscuro", true), "claro");
  assert.equal(tema(false, "claro", true), "claro");
  assert.equal(tema(false, "oscuro", false), "oscuro");
  assert.equal(tema(false, null, true), "oscuro");
  assert.equal(tema(false, null, false), "claro");
  assert.equal(tema(false, "valor raro", false), "claro");
});

test("con el almacenamiento bloqueado no falla", (t) => {
  const anterior = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    get() {
      throw new Error("bloqueado");
    },
  });
  t.after(() => {
    if (anterior) Object.defineProperty(globalThis, "localStorage", anterior);
    else delete globalThis.localStorage;
  });
  assert.equal(leerPreferencia("tema"), null);
  assert.doesNotThrow(() => guardarPreferencia("tema", "oscuro"));
});
