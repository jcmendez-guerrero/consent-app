// Forma canónica de las filas para comparar SQL Server y PostgreSQL. Sin dependencias.
// Se borra junto con la herramienta de copia (T064).
import { createHash } from "node:crypto";

// "columna" es texto; el sufijo da otro tipo: i instante, d fecha, b booleano, n entero,
// 1 o 2 decimales fijos.
const columnas = (lista) =>
  lista
    .trim()
    .split(/\s+/)
    .map((c) => c.split(":"))
    .map(([nombre, tipo = "t"]) => [nombre, tipo]);

// En orden de dependencia (el de copia) y con las columnas en el orden del esquema.
export const TABLES = [
  [
    "clientes",
    "id nombre_apellidos dni_nie telefono email creado_en:i actualizado_en:i",
  ],
  [
    "mascotas",
    `id cliente_id nombre especie raza edad:1 peso_aprox_kg:2 microchip observaciones_generales
     creado_en:i actualizado_en:i`,
  ],
  [
    "consentimientos",
    `id cliente_id mascota_id fecha:i firma_tipo firma firma_tienda clausulas_respuestas estado
     condiciones_preexistentes condiciones_preexistentes_otras autoriza_fotos:b
     autoriza_comunicaciones:b legal_version legal_hash revocado:i creado_por creado_en:i
     consent_blob_path formato_aceptacion legal_hashes firma_sesion_id firma_grupo_id`,
  ],
  [
    "visitas",
    `id mascota_id fecha:d estado servicios tratamiento precio:2 hallazgos_ingreso
     hallazgos_entrega notas_ingreso hora_ingreso clausulas_respuesta_condiciones
     firma_ingreso_tipo firma_ingreso_data firma_tienda_ingreso autoriza_fotos_redes:b
     cuidados_checklist notas_cuidado_entrega hora_aviso_listo hora_recogida recargo_por_demora:2
     comportamiento_chips comportamiento_notas firma_entrega_tipo firma_entrega_data
     firma_tienda_entrega creado_por creado_en:i actualizado_en:i condiciones_version
     condiciones_hash condiciones_con_recargos:b duracion_estimada_min:n
     comportamiento_declarado:b hora_inicio_servicio parasitos_detectados:b parasitos_decision
     parasitos_motivo interrumpida:b interrupcion_causa interrupcion_motivo hora_interrupcion
     importe_retenido:2 firma_grupo_id firma_unica_hash`,
  ],
  [
    "tratamientos",
    "id mascota_id visita_id fecha:d tipo_servicio personal notas fuente creado_en:i",
  ],
  [
    "visita_contactos",
    "id visita_id motivo canal fecha_hora:i persona resultado nota creado_en:i",
  ],
  [
    "visita_cargos",
    `id visita_id tipo descripcion importe:2 origen receta_referencia respuesta contacto_id
     creado_por creado_en:i`,
  ],
  [
    "sesiones_firma",
    `id token_hash tipo estado payload resultado dispositivo creado_por creado_en:i
     actualizado_en:i expira_en:i`,
  ],
].map(([name, lista]) => ({ name, columns: columnas(lista) }));

// DATE llega como Date a medianoche UTC (mssql) o como 'AAAA-MM-DD' (pg).
export function soloFecha(valor) {
  return valor instanceof Date ? valor.toISOString().slice(0, 10) : valor;
}

function canonico(valor, tipo) {
  if (valor === null || valor === undefined) return "\\N";
  if (tipo === "i") return valor.toISOString();
  if (tipo === "d") return soloFecha(valor);
  if (tipo === "1" || tipo === "2") return Number(valor).toFixed(Number(tipo));
  return String(valor);
}

export function canonicalRow(table, row) {
  return TABLES.find((t) => t.name === table)
    .columns.map(([col, tipo]) => canonico(row[col], tipo))
    .join("\u001f");
}

const huellas = (table, filas) =>
  new Map(
    filas.map((f) => [
      f.id,
      createHash("sha256").update(canonicalRow(table, f)).digest("hex"),
    ]),
  );

// Solo ids: ni valores ni huellas salen del proceso.
export function compararTablas(name, origen, destino) {
  const a = huellas(name, origen);
  const b = huellas(name, destino);
  const mismatches = [...new Set([...a.keys(), ...b.keys()])]
    .filter((id) => a.get(id) !== b.get(id))
    .sort();
  return {
    name,
    sourceCount: origen.length,
    targetCount: destino.length,
    mismatches,
    ok: mismatches.length === 0 && origen.length === destino.length,
  };
}
