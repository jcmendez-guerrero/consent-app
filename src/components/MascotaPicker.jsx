import { useMemo, useState } from "react";
import { useDB, consentimientoVigente } from "../lib/store";
import { inputCls, Badge } from "./ui";
import Icon from "./Icon";

/**
 * Buscador de mascota por nombre de mascota, nombre del tutor, DNI o microchip.
 * onSelect({cliente, mascota, consentimiento}) — consentimiento puede ser null.
 */
export default function MascotaPicker({
  onSelect,
  onChange,
  seleccionada,
  placeholder = "Buscar por mascota, tutor, DNI/NIE o microchip…",
}) {
  const db = useDB();
  const [q, setQ] = useState("");
  const handleSelect = onSelect || onChange;
  const selId =
    typeof seleccionada === "object" && seleccionada !== null
      ? seleccionada.mascota?.id || seleccionada.id
      : seleccionada;

  const resultados = useMemo(() => {
    const term = q.trim().toLowerCase();
    return db.mascotas
      .map((m) => {
        const cliente = db.clientes.find((c) => c.id === m.cliente_id);
        return {
          mascota: m,
          cliente,
          consentimiento: consentimientoVigente(db, m.id),
        };
      })
      .filter(({ mascota, cliente }) => {
        if (!term) return true;
        return [
          mascota.nombre,
          mascota.microchip,
          cliente?.nombre_apellidos,
          cliente?.dni_nie,
          cliente?.telefono,
        ]
          .filter(Boolean)
          .some((v) => v.toLowerCase().includes(term));
      })
      .sort((a, b) => a.mascota.nombre.localeCompare(b.mascota.nombre));
  }, [db, q]);

  return (
    <div>
      <input
        className={inputCls}
        placeholder={placeholder}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        aria-label="Buscar mascota"
      />
      <ul className="mt-2 max-h-64 space-y-1.5 overflow-y-auto">
        {resultados.map((r) => (
          <li key={r.mascota.id}>
            <button
              type="button"
              onClick={() => handleSelect?.(r)}
              className={`w-full rounded-xl border px-4 py-3 text-left transition ${
                selId === r.mascota.id
                  ? "border-brand-600 bg-info-subtle"
                  : "border-outline-variant bg-surface-white hover:bg-brand-50"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 font-bold text-on-surface">
                  {selId === r.mascota.id && (
                    <Icon
                      name="check_circle"
                      className="text-brand-600"
                      label="Seleccionada"
                    />
                  )}
                  {r.mascota.nombre}
                  <span className="ml-2 text-sm font-normal text-on-surface-variant">
                    {r.mascota.raza}
                  </span>
                </span>
                {r.consentimiento ? (
                  <Badge tipo="ok">Consentimiento vigente</Badge>
                ) : (
                  <Badge tipo="error">Sin consentimiento</Badge>
                )}
              </div>
              <div className="text-sm text-on-surface-variant">
                {r.cliente?.nombre_apellidos} · {r.cliente?.dni_nie} ·{" "}
                {r.cliente?.telefono}
              </div>
            </button>
          </li>
        ))}
        {resultados.length === 0 && (
          <li className="rounded-xl border border-dashed border-brand-300 px-4 py-3 text-sm text-on-surface-variant">
            No hay mascotas registradas{q && " con esa búsqueda"}. Da de alta al
            cliente en el formulario de consentimiento.
          </li>
        )}
      </ul>
    </div>
  );
}
