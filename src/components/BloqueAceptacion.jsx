import { useState } from "react";

/**
 * Bloque de aceptación simplificada:
 * - Colapsado por defecto con resumen siempre visible.
 * - Cláusulas completas desplegables (y siempre visibles al imprimir).
 * - Control de aceptación nunca preseleccionado.
 * - Modo opcional: único checkbox desmarcado por defecto.
 * - Objetivos táctiles >= 44x44 px.
 * - Errores señalados con texto e icono, no solo color.
 */
export default function BloqueAceptacion({
  titulo,
  resumen,
  clausulas = [],
  valor = null,
  onChange,
  opcional = false,
  error = "",
  readOnly = false,
}) {
  const [desplegado, setDesplegado] = useState(false);

  return (
    <div
      className={`rounded-xl border p-3 sm:p-4 transition ${
        error
          ? "border-danger/30 bg-danger-subtle/40"
          : valor === "acepta" || (opcional && valor)
            ? "border-brand-400 bg-brand-50/50"
            : valor === "rechaza"
              ? "border-warning/40 bg-warning-subtle/40"
              : "border-outline-variant bg-surface-white"
      }`}
    >
      <div className="flex flex-col gap-1.5 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 className="font-display text-sm sm:text-base font-bold text-on-surface">
            {titulo}
          </h3>
          {resumen && (
            <p className="mt-0.5 text-xs sm:text-sm leading-snug text-on-surface-variant">
              {resumen}
            </p>
          )}
        </div>
        {clausulas.length > 0 && (
          <button
            type="button"
            onClick={() => setDesplegado((prev) => !prev)}
            className="min-h-11 mt-0.5 inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg border border-brand-300 px-2.5 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-100 print:hidden"
            aria-expanded={desplegado}
          >
            {desplegado ? "Ocultar cláusulas" : "Ver cláusulas"}
          </button>
        )}
      </div>

      {clausulas.length > 0 && (
        <div
          className={`mt-2.5 space-y-2 rounded-lg border border-outline-variant bg-brand-50/30 p-2.5 text-xs leading-normal text-on-surface-variant ${
            desplegado ? "block" : "hidden print:block"
          }`}
        >
          {clausulas.map((c, i) => (
            <div
              key={c.id || i}
              className="border-b border-outline-variant pb-2 last:border-0 last:pb-0"
            >
              <p className="font-semibold text-on-surface">{c.titulo}</p>
              <p className="mt-0.5 text-on-surface-variant">{c.texto}</p>
            </div>
          ))}
        </div>
      )}

      {!readOnly && (
        <div className="mt-2.5 pt-2 border-t border-outline-variant print:hidden">
          {opcional ? (
            <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2.5 text-xs sm:text-sm font-semibold text-on-surface">
              <input
                type="checkbox"
                checked={Boolean(valor)}
                onChange={(e) => onChange?.(e.target.checked)}
                className="h-5 w-5 rounded accent-brand-600"
              />
              <span>He leído y autorizo esta opción</span>
            </label>
          ) : (
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => onChange?.(valor === "acepta" ? null : "acepta")}
                className={`inline-flex min-h-[44px] min-w-[100px] items-center justify-center rounded-xl border px-4 py-2 text-xs sm:text-sm font-bold transition ${
                  valor === "acepta"
                    ? "border-success bg-success text-white shadow-sm"
                    : "border-brand-300 bg-surface-white text-brand-700 hover:bg-brand-100"
                }`}
              >
                {valor === "acepta" ? "✓ Aceptado" : "Acepto"}
              </button>
              <button
                type="button"
                onClick={() =>
                  onChange?.(valor === "rechaza" ? null : "rechaza")
                }
                className={`inline-flex min-h-[44px] min-w-[100px] items-center justify-center rounded-xl border px-4 py-2 text-xs sm:text-sm font-bold transition ${
                  valor === "rechaza"
                    ? "border-danger bg-danger text-white shadow-sm"
                    : "border-brand-300 bg-surface-white text-brand-700 hover:bg-brand-100"
                }`}
              >
                {valor === "rechaza" ? "✕ Rechazado" : "Rechazo"}
              </button>
            </div>
          )}

          {error && (
            <div className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-danger">
              <span aria-hidden="true" className="font-bold">
                ⚠️
              </span>
              <span>{error}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
