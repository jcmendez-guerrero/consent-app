import { Router } from "express";
import { getPool, sql } from "../db/pool.js";
import { mapMascota } from "../lib/mappers.js";
import { upsertMascota } from "../lib/registros.js";

const router = Router();

router.get("/", async (req, res, next) => {
  try {
    const pool = await getPool();
    const result = await pool
      .request()
      .query("SELECT * FROM mascotas ORDER BY nombre");
    res.json(result.recordset.map(mapMascota));
  } catch (err) {
    next(err);
  }
});

router.post("/", async (req, res, next) => {
  try {
    const pool = await getPool();
    const m = req.body;
    const id = await upsertMascota(() => pool.request(), m, m.cliente_id);
    res.status(201).json({ id });
  } catch (err) {
    next(err);
  }
});

router.put("/:id", async (req, res, next) => {
  try {
    const pool = await getPool();
    const m = req.body;
    const result = await pool
      .request()
      .input("id", sql.NVarChar, req.params.id)
      .input("nombre", sql.NVarChar, m.nombre)
      .input("raza", sql.NVarChar, m.raza || null)
      .input("edad", sql.Decimal(4, 1), m.edad || null)
      .input("peso_aprox_kg", sql.Decimal(5, 2), m.peso_aprox_kg || null)
      .input("microchip", sql.NVarChar, m.microchip || null)
      .input(
        "observaciones_generales",
        sql.NVarChar,
        m.observaciones_generales || null,
      )
      .input("especie", sql.NVarChar, m.especie || "perro").query(`
        UPDATE mascotas
        SET nombre = @nombre, raza = @raza, edad = @edad, peso_aprox_kg = @peso_aprox_kg,
            microchip = @microchip, observaciones_generales = @observaciones_generales,
            especie = @especie, actualizado_en = now()
        WHERE id = @id
      `);
    if (!result.rowsAffected[0]) {
      return res.status(404).json({ error: "Mascota no encontrada" });
    }
    res.json({ id: req.params.id });
  } catch (err) {
    next(err);
  }
});

export default router;
