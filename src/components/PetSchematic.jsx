import { useState } from "react";
import {
  VISTAS_WEB,
  DOG_VIEWS,
  SEVERIDADES,
  colorSeveridad,
  labelZona,
} from "./dogViews";
import { GENERIC_CUADRUPEDO, labelZonaGenerico } from "./genericViews";

function Shape({ def, ...props }) {
  if (def.tipo === "circle")
    return <circle cx={def.cx} cy={def.cy} r={def.r} {...props} />;
  if (def.tipo === "ellipse")
    return (
      <ellipse cx={def.cx} cy={def.cy} rx={def.rx} ry={def.ry} {...props} />
    );
  if (def.tipo === "rect")
    return (
      <rect
        x={def.x}
        y={def.y}
        width={def.width}
        height={def.height}
        rx={def.rx}
        {...props}
      />
    );
  return <path d={def.d} {...props} />;
}

/**
 * Esquema corporal interactivo para cualquier especie.
 * - especie: 'perro' (default) → silueta canina; cualquier otro valor → silueta genérica.
 * - hallazgos: [{vista, zona_id, descripcion, severidad}]
 * - onChange: actualiza la lista (si falta, el componente es de solo lectura)
 * - referencia: hallazgos previos (p. ej. del ingreso) mostrados en gris tenue
 * - svgIdPrefix: para capturar los SVG al generar el PDF
 */
export default function PetSchematic({
  especie = "perro",
  hallazgos = [],
  onChange,
  referencia = [],
  svgIdPrefix = "esquema",
}) {
  const [vista, setVista] = useState("perfil");
  const [editor, setEditor] = useState(null);
  const readOnly = !onChange;

  const views = especie === "perro" ? DOG_VIEWS : GENERIC_CUADRUPEDO;
  const view = views[vista] ?? views["perfil"];
  const getLabel = especie === "perro" ? labelZona : labelZonaGenerico;

  const hallazgoEn = (zonaId) =>
    hallazgos.find((h) => h.vista === vista && h.zona_id === zonaId);
  const referenciaEn = (zonaId) =>
    referencia.find((h) => h.vista === vista && h.zona_id === zonaId);
  const countVista = (v) => hallazgos.filter((h) => h.vista === v).length;

  function abrirEditor(zonaId) {
    if (readOnly) return;
    const existente = hallazgoEn(zonaId);
    setEditor({
      zona_id: zonaId,
      descripcion: existente?.descripcion || "",
      severidad: existente?.severidad || "leve",
      existente: !!existente,
    });
  }

  function guardar() {
    if (!editor.descripcion.trim()) return;
    const nuevo = {
      vista,
      zona_id: editor.zona_id,
      descripcion: editor.descripcion.trim(),
      severidad: editor.severidad,
    };
    const rest = hallazgos.filter(
      (h) => !(h.vista === vista && h.zona_id === editor.zona_id),
    );
    onChange([...rest, nuevo]);
    setEditor(null);
  }

  function eliminar() {
    onChange(
      hallazgos.filter(
        (h) => !(h.vista === vista && h.zona_id === editor.zona_id),
      ),
    );
    setEditor(null);
  }

  return (
    <div className="rounded-xl border border-outline-variant bg-surface-white p-4">
      <div
        className="mb-3 flex gap-2"
        role="tablist"
        aria-label="Vista del esquema corporal"
      >
        {VISTAS_WEB.map((v) => (
          <button
            key={v.id}
            type="button"
            role="tab"
            aria-selected={vista === v.id}
            onClick={() => {
              setVista(v.id);
              setEditor(null);
            }}
            className={`min-h-11 rounded-full px-4 py-2 text-sm font-semibold transition ${
              vista === v.id
                ? "bg-brand-600 text-white"
                : "bg-brand-100 text-brand-700 hover:bg-brand-200"
            }`}
          >
            {v.label}
            {countVista(v.id) > 0 && (
              <span className="ml-2 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-surface-white/90 px-1 text-xs font-bold text-brand-700">
                {countVista(v.id)}
              </span>
            )}
          </button>
        ))}
      </div>

      <svg
        id={`${svgIdPrefix}-${vista}`}
        viewBox={view.viewBox}
        className="w-full touch-manipulation select-none"
        style={{
          maxHeight: 380,
          background: "var(--color-surface-ice)",
          borderRadius: 12,
        }}
      >
        <g
          fill="var(--color-brand-200)"
          stroke="var(--color-brand-300)"
          strokeWidth="1.5"
        >
          {view.silueta.map((s, i) => (
            <Shape key={i} def={s} />
          ))}
        </g>

        {view.zonas.map((z) => {
          const h = hallazgoEn(z.id);
          const ref = !h && referenciaEn(z.id);
          const enEdicion = editor?.zona_id === z.id;
          return (
            <g key={z.id}>
              <Shape
                def={z}
                role="button"
                tabIndex={readOnly ? -1 : 0}
                aria-label={`${z.label}${h ? ` — hallazgo ${h.severidad}: ${h.descripcion}` : ref ? " — hallazgo del ingreso (referencia)" : ""}`}
                onClick={() => abrirEditor(z.id)}
                onKeyDown={(e) => e.key === "Enter" && abrirEditor(z.id)}
                fill={
                  h
                    ? colorSeveridad(h.severidad)
                    : ref
                      ? "var(--color-outline)"
                      : "transparent"
                }
                fillOpacity={h ? 0.65 : ref ? 0.45 : 0}
                stroke={
                  enEdicion
                    ? "var(--text-color-brand-600)"
                    : h
                      ? colorSeveridad(h.severidad)
                      : "var(--color-brand-500)"
                }
                strokeWidth={enEdicion ? 3 : h ? 2 : 1}
                strokeDasharray={h || ref ? "none" : "4 3"}
                strokeOpacity={h || ref ? 1 : 0.45}
                style={{ cursor: readOnly ? "default" : "pointer" }}
              />
              {h && (
                <circle
                  cx={z.cx ?? z.x + z.width / 2}
                  cy={
                    (z.cy ?? z.y + z.height / 2) -
                    (z.ry || z.r || z.height / 2) -
                    2
                  }
                  r="5"
                  fill={colorSeveridad(h.severidad)}
                  stroke="var(--color-surface-white)"
                  strokeWidth="1.5"
                  pointerEvents="none"
                />
              )}
            </g>
          );
        })}
      </svg>

      <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-brand-700">
        {SEVERIDADES.map((s) => (
          <span key={s.id} className="flex items-center gap-1.5">
            <span
              className="h-3 w-3 rounded-full"
              style={{ background: s.color }}
            />
            {s.label}
          </span>
        ))}
        {referencia.length > 0 && (
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full bg-outline/60" />
            Hallazgo del ingreso (referencia)
          </span>
        )}
        {!readOnly && (
          <span className="ml-auto italic">
            Toca una zona para registrar un hallazgo
          </span>
        )}
      </div>

      {editor && (
        <div className="mt-3 rounded-xl border-2 border-brand-300 bg-brand-50 p-4">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="font-semibold text-on-surface">
              {getLabel(vista, editor.zona_id)}{" "}
              <span className="text-sm font-normal text-on-surface-variant">
                ({VISTAS_WEB.find((v) => v.id === vista)?.label ?? vista})
              </span>
            </h3>
            {editor.existente && (
              <button
                type="button"
                onClick={eliminar}
                className="min-h-11 text-sm font-semibold text-danger hover:underline"
              >
                Eliminar hallazgo
              </button>
            )}
          </div>
          <textarea
            autoFocus
            value={editor.descripcion}
            onChange={(e) =>
              setEditor({ ...editor, descripcion: e.target.value })
            }
            placeholder="Describe el hallazgo: nudos, herida, parásitos, bulto, irritación…"
            rows={2}
            className="w-full rounded-lg border border-outline bg-surface-white p-3 text-sm focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-300"
          />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {SEVERIDADES.map((s) => (
              <button
                key={s.id}
                type="button"
                aria-pressed={editor.severidad === s.id}
                onClick={() => setEditor({ ...editor, severidad: s.id })}
                className={`min-h-11 rounded-full px-4 py-2 text-sm font-semibold transition ${
                  editor.severidad === s.id
                    ? "text-brand-900 shadow"
                    : "bg-surface-white text-on-surface border border-outline-variant"
                }`}
                style={editor.severidad === s.id ? { background: s.color } : {}}
              >
                {s.label}
              </button>
            ))}
            <div className="ml-auto flex gap-2">
              <button
                type="button"
                onClick={() => setEditor(null)}
                className="min-h-11 rounded-lg px-4 py-2 text-sm font-semibold text-brand-600 hover:bg-brand-100"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={guardar}
                disabled={!editor.descripcion.trim()}
                className="min-h-11 rounded-lg bg-brand-600 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-40"
              >
                Guardar hallazgo
              </button>
            </div>
          </div>
        </div>
      )}

      {hallazgos.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {hallazgos.map((h) => (
            <li
              key={`${h.vista}-${h.zona_id}`}
              className="flex items-start gap-2 text-sm"
            >
              <span
                className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ background: colorSeveridad(h.severidad) }}
              />
              <span>
                <strong>{getLabel(h.vista, h.zona_id)}</strong>{" "}
                <span className="text-on-surface-variant">
                  ({VISTAS_WEB.find((v) => v.id === h.vista)?.label ?? h.vista})
                </span>
                : {h.descripcion}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
