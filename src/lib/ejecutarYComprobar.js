import { getDB, refetch } from "./store.js";

// Revocar y eliminar guardan y después recargan, así que un error no prueba que no se guardara:
// se recarga una vez y se mira el resultado. Devuelve false si tampoco se puede comprobar.
export async function ejecutarYComprobar(accion, estaHecho) {
  try {
    await accion();
    return true;
  } catch (error) {
    try {
      await refetch();
    } catch {
      return false;
    }
    if (estaHecho(getDB())) return true;
    throw error;
  }
}
