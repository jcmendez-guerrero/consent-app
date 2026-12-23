import { useState } from "react";
import { useParams, Link } from "react-router-dom";
import { useDirty } from "../contexts/DirtyContext";
import { useDB, useDBStatus, iniciarServicio } from "../lib/store";
import { horaAhora } from "../lib/utils";
import { Card, Aviso, Estado } from "../components/ui";
import CargosVisita from "../components/CargosVisita";

export default function VisitaIncidencias() {
  const { visitaId } = useParams();
  const db = useDB();
  const { setDirty } = useDirty();

  const [iniciando, setIniciando] = useState(false);
  const [error, setError] = useState("");

  const { isLoading: cargandoDB } = useDBStatus();
  const visita = db.visitas.find((v) => v.id === visitaId);
  const mascota = visita
    ? db.mascotas.find((m) => m.id === visita.mascota_id)
    : null;
  const cliente = mascota
    ? db.clientes.find((c) => c.id === mascota.cliente_id)
    : null;

  if (!visita) {
    return (
      <div className="space-y-4">
        <Estado
          tipo={cargandoDB ? "cargando" : "vacio"}
          mensaje="Cargando datos de la visita o visita no encontrada…"
        />
        <Link
          to="/"
          className="inline-flex min-h-11 items-center text-sm font-bold text-brand-600 hover:underline"
        >
          ← Volver al inicio
        </Link>
      </div>
    );
  }

  const tieneAntecedentesDificiles =
    (visita.comportamiento_chips || []).some((chip) =>
      ["Nervioso", "Agresivo", "Miedoso"].includes(chip),
    ) ||
    (mascota?.observaciones_generales &&
      /nervios|agresiv|mied/i.test(mascota.observaciones_generales));

  async function handleIniciarServicio() {
    setIniciando(true);
    setError("");
    try {
      await iniciarServicio(visita.id, horaAhora());
    } catch (e) {
      setError(e.message || "No se pudo registrar la hora de inicio");
    } finally {
      setIniciando(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Link
              to="/"
              className="inline-flex min-h-11 items-center text-sm font-semibold text-on-surface-variant hover:text-brand-700"
            >
              ← Inicio
            </Link>
            <span aria-hidden="true" className="text-on-surface-variant">
              /
            </span>
            <span className="text-sm text-on-surface-variant">
              Incidencias y cargos
            </span>
          </div>
          <h1 className="font-display text-2xl font-bold text-on-surface">
            Gestión del servicio · {mascota?.nombre || "Mascota"}
          </h1>
          <p className="text-sm text-on-surface-variant">
            Tutor: {cliente?.nombre_apellidos || "—"} (
            {cliente?.telefono || "—"})
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link
            to={`/entrega/${visita.id}`}
            className="min-h-11 inline-flex items-center justify-center rounded-lg border border-brand-300 bg-surface-white px-4 py-2 text-sm font-semibold text-brand-700 hover:bg-brand-50"
          >
            Ir a Entrega →
          </Link>
        </div>
      </div>

      {error && <Aviso tipo="error">{error}</Aviso>}

      {/* Cabecera del servicio */}
      <Card title="Estado del servicio en curso">
        <div className="grid gap-4 sm:grid-cols-3 text-sm">
          <div>
            <span className="block text-xs font-semibold text-on-surface-variant">
              Servicios contratados
            </span>
            <span className="font-bold text-on-surface">
              {(visita.servicios || []).join(", ") || "Dermospa"}
            </span>
          </div>
          <div>
            <span className="block text-xs font-semibold text-on-surface-variant">
              Precio base acordado
            </span>
            <span className="font-bold text-on-surface">{visita.precio} €</span>
          </div>
          <div>
            <span className="block text-xs font-semibold text-on-surface-variant">
              Hora de ingreso
            </span>
            <span className="font-bold text-on-surface">
              {visita.hora_ingreso || "—"}
            </span>
          </div>
        </div>

        <div className="mt-4 pt-4 border-t border-outline-variant flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-xs font-semibold text-on-surface-variant block">
              Hora de inicio del servicio:
            </span>
            <span className="text-sm font-bold text-on-surface">
              {visita.hora_inicio_servicio
                ? `${visita.hora_inicio_servicio} (en curso)`
                : "Aún no registrado"}
            </span>
          </div>

          {!visita.hora_inicio_servicio && (
            <button
              type="button"
              onClick={handleIniciarServicio}
              disabled={iniciando}
              className="min-h-11 rounded-lg bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
            >
              {iniciando ? "Registrando…" : "Iniciar servicio ahora"}
            </button>
          )}
        </div>
      </Card>

      {/* Recordatorio preventivo si hay chips de comportamiento difícil */}
      {tieneAntecedentesDificiles && (
        <Aviso tipo="info">
          ℹ️ <strong>Recordatorio preventivo:</strong> La mascota tiene
          antecedentes de nerviosismo, miedo o agresividad. Si presenta
          dificultades graves que exijan esfuerzo adicional, puede aplicarse el
          recargo de manipulación de 10 € tras comunicarlo al tutor.
        </Aviso>
      )}

      {/* Verificación de condiciones_con_recargos */}
      {!visita.condiciones_con_recargos ? (
        <Aviso tipo="error">
          ⚠️ <strong>Funcionalidad bloqueada:</strong> Esta visita fue
          registrada sin las condiciones de recargo e interrupción (o con una
          versión anterior). Por imperativo contractual y legal (FR-025), no es
          posible registrar recargos ni interrupciones para esta visita.
        </Aviso>
      ) : (
        // No se desmarca al guardar: hay varios formularios y otro puede seguir a medias.
        <div onChange={() => setDirty(true)}>
          <CargosVisita visita={visita} />
        </div>
      )}
    </div>
  );
}
