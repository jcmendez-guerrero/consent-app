import { useState, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  useDB,
  useDBStatus,
  consentimientoVigente,
  ultimoConsentimiento,
  revocarConsentimiento,
  eliminarCliente,
  exportarCliente,
  fetchTratamientos,
  uploadConsentBlob,
  fetchConsentimiento,
  refetch,
} from "../lib/store";
import {
  CLAUSULAS_CONSENTIMIENTO,
  CLAUSULA_IMAGENES,
  CLAUSULA_COMUNICACIONES,
} from "../lib/legal";
import { descargarJSON, fmtFecha } from "../lib/utils";
import { pdfConsentimiento } from "../lib/pdf";
import { Card, Aviso, Estado, Badge } from "../components/ui";
import Icon from "../components/Icon";

export default function Clientes() {
  const db = useDB();
  const { isLoading: cargandoDB, loadError: errorDB } = useDBStatus();
  const navigate = useNavigate();
  const [confirmando, setConfirmando] = useState(null);
  const [historial, setHistorial] = useState({}); // mascota_id → TratamientoRecord[]
  const [cargandoHistorial, setCargandoHistorial] = useState({});
  const [petActiva, setPetActiva] = useState({});
  const [blobUpload, setBlobUpload] = useState({}); // consentimiento_id → {subiendo, error, exito}
  const fileInputRefs = useRef({});

  async function verHistorial(mascotaId) {
    if (historial[mascotaId]) {
      setHistorial((prev) => {
        const next = { ...prev };
        delete next[mascotaId];
        return next;
      });
      return;
    }
    setCargandoHistorial((prev) => ({ ...prev, [mascotaId]: true }));
    try {
      const data = await fetchTratamientos(mascotaId);
      setHistorial((prev) => ({ ...prev, [mascotaId]: data }));
    } catch {
      setHistorial((prev) => ({ ...prev, [mascotaId]: [] }));
    } finally {
      setCargandoHistorial((prev) => ({ ...prev, [mascotaId]: false }));
    }
  }

  async function subirConsentimiento(consentimientoId, file) {
    setBlobUpload((prev) => ({
      ...prev,
      [consentimientoId]: { subiendo: true, error: "", exito: false },
    }));
    try {
      await uploadConsentBlob(consentimientoId, file);
      setBlobUpload((prev) => ({
        ...prev,
        [consentimientoId]: { subiendo: false, error: "", exito: true },
      }));
    } catch (e) {
      setBlobUpload((prev) => ({
        ...prev,
        [consentimientoId]: { subiendo: false, error: e.message, exito: false },
      }));
    }
  }

  const clientes = [...db.clientes].sort((a, b) =>
    a.nombre_apellidos.localeCompare(b.nombre_apellidos),
  );

  async function regenerarPDF(cliente, mascota, consentimiento) {
    await pdfConsentimiento({
      cliente,
      mascota,
      consentimiento: await fetchConsentimiento(consentimiento.id),
      clausulas: CLAUSULAS_CONSENTIMIENTO,
      clausulaImagenes: CLAUSULA_IMAGENES,
      clausulaComunicaciones: CLAUSULA_COMUNICACIONES,
    });
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="flex items-center gap-3 font-display text-2xl font-bold text-on-surface">
          Clientes y mascotas
          <Badge>{clientes.length} clientes</Badge>
        </h1>
        <p className="text-sm text-on-surface-variant">
          Consentimientos, histórico de visitas y derechos RGPD (exportar /
          suprimir / revocar).
        </p>
      </div>

      {cargandoDB && (
        <Estado
          tipo="cargando"
          mensaje="Cargando datos… Por favor, espera un momento."
        />
      )}

      {errorDB && (
        <Estado
          tipo="error"
          mensaje={`Error al conectar con la base de datos: ${errorDB}. Comprueba tu conexión.`}
          onReintentar={refetch}
        />
      )}

      {!cargandoDB && clientes.length === 0 && (
        <Aviso tipo="info">
          Todavía no hay clientes. El alta se hace firmando el{" "}
          <Link to="/consentimiento" className="font-bold underline">
            consentimiento informado
          </Link>
          .
        </Aviso>
      )}

      {clientes.map((cliente) => {
        const mascotas = db.mascotas.filter((m) => m.cliente_id === cliente.id);
        const activaId = mascotas.some((m) => m.id === petActiva[cliente.id])
          ? petActiva[cliente.id]
          : mascotas[0]?.id;
        return (
          <Card
            key={cliente.id}
            title={cliente.nombre_apellidos}
            subtitle={`${cliente.dni_nie} · ${cliente.telefono}${cliente.email ? ` · ${cliente.email}` : ""}`}
          >
            {mascotas.length > 1 && (
              <div
                role="tablist"
                aria-label={`Mascotas de ${cliente.nombre_apellidos}`}
                className="mb-3 flex flex-wrap gap-1 border-b border-outline-variant"
              >
                {mascotas.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    role="tab"
                    aria-selected={m.id === activaId}
                    onClick={() =>
                      setPetActiva((prev) => ({ ...prev, [cliente.id]: m.id }))
                    }
                    className={`-mb-px inline-flex min-h-11 items-center gap-2 border-b-2 px-4 text-sm font-semibold transition ${
                      m.id === activaId
                        ? "border-brand-600 text-brand-700"
                        : "border-transparent text-on-surface-variant hover:text-brand-700"
                    }`}
                  >
                    <Icon name="pets" size={18} />
                    {m.nombre}
                  </button>
                ))}
              </div>
            )}
            <ul className="space-y-3">
              {mascotas
                .filter((m) => m.id === activaId)
                .map((mascota) => {
                  const consent = consentimientoVigente(db, mascota.id);
                  const ultimo = ultimoConsentimiento(db, mascota.id);
                  const visitas = db.visitas
                    .filter((v) => v.mascota_id === mascota.id)
                    .sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
                  return (
                    <li
                      key={mascota.id}
                      className="rounded-xl border border-outline-variant p-4"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-on-surface">
                          {mascota.nombre}
                        </span>
                        <span className="text-sm text-on-surface-variant">
                          {mascota.raza || "raza s/e"} ·{" "}
                          {mascota.microchip || "sin microchip"}
                        </span>
                        {consent ? (
                          <span className="rounded-full bg-success-subtle px-2.5 py-0.5 text-xs font-bold text-success">
                            Consentimiento del {fmtFecha(consent.fecha)}
                            {consent.firma_tipo === "papel"
                              ? " · firmado en papel"
                              : ""}
                            {consent.autoriza_fotos
                              ? " · fotos SÍ"
                              : " · fotos NO"}
                          </span>
                        ) : ultimo &&
                          ultimo.estado === "rechazado" &&
                          !ultimo.revocado ? (
                          <span className="rounded-full bg-danger-subtle px-2.5 py-0.5 text-xs font-bold text-danger">
                            Rechazado por el tutor el {fmtFecha(ultimo.fecha)}
                          </span>
                        ) : (
                          <span className="rounded-full bg-danger-subtle px-2.5 py-0.5 text-xs font-bold text-danger">
                            Sin consentimiento vigente
                          </span>
                        )}
                        <span className="text-xs text-on-surface-variant">
                          {visitas.length} visita(s)
                        </span>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-2 text-sm">
                        {consent ? (
                          <>
                            <button
                              className="min-h-11 rounded-lg border border-brand-300 px-3 py-1.5 font-semibold text-brand-600 hover:bg-brand-100"
                              onClick={() =>
                                regenerarPDF(cliente, mascota, consent)
                              }
                            >
                              Descargar consentimiento (PDF)
                            </button>
                            <button
                              className="min-h-11 rounded-lg border border-brand-300 px-3 py-1.5 font-semibold text-brand-600 hover:bg-brand-100"
                              onClick={() =>
                                navigate(`/consentimiento/${consent.id}/editar`)
                              }
                            >
                              Editar consentimiento
                            </button>
                            <button
                              className="min-h-11 rounded-lg border border-danger/30 px-3 py-1.5 font-semibold text-danger hover:bg-danger-subtle"
                              onClick={async () => {
                                if (
                                  window.confirm(
                                    `¿Revocar el consentimiento de ${mascota.nombre}? Habrá que firmar uno nuevo antes de la próxima visita.`,
                                  )
                                )
                                  await revocarConsentimiento(consent.id);
                              }}
                            >
                              Revocar consentimiento
                            </button>
                            {/* Blob upload for manual paper consent */}
                            <input
                              type="file"
                              accept=".jpg,.jpeg,.png,.pdf"
                              className="hidden"
                              ref={(el) => {
                                fileInputRefs.current[consent.id] = el;
                              }}
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) subirConsentimiento(consent.id, f);
                              }}
                            />
                            <button
                              className="min-h-11 rounded-lg border border-brand-300 px-3 py-1.5 font-semibold text-brand-600 hover:bg-brand-100"
                              onClick={() =>
                                fileInputRefs.current[consent.id]?.click()
                              }
                              disabled={blobUpload[consent.id]?.subiendo}
                            >
                              {blobUpload[consent.id]?.subiendo
                                ? "Subiendo…"
                                : "Subir consentimiento en papel"}
                            </button>
                            {consent.consent_blob_path &&
                              !blobUpload[consent.id]?.exito && (
                                <span className="rounded-full bg-success-subtle px-2.5 py-0.5 text-xs font-bold text-success">
                                  Papel digitalizado ✓
                                </span>
                              )}
                            {blobUpload[consent.id]?.exito && (
                              <span className="rounded-full bg-success-subtle px-2.5 py-0.5 text-xs font-bold text-success">
                                Subida completada ✓
                              </span>
                            )}
                            {blobUpload[consent.id]?.error && (
                              <div className="w-full">
                                <Aviso tipo="error">
                                  {blobUpload[consent.id].error}{" "}
                                  <button
                                    className="font-bold underline"
                                    onClick={() =>
                                      fileInputRefs.current[consent.id]?.click()
                                    }
                                  >
                                    Reintentar
                                  </button>
                                </Aviso>
                              </div>
                            )}
                          </>
                        ) : (
                          <Link
                            to={`/consentimiento?cliente=${cliente.id}&mascota=${mascota.id}`}
                            className="min-h-11 inline-flex items-center justify-center rounded-lg bg-brand-600 px-3 py-1.5 font-semibold text-white hover:bg-brand-700"
                          >
                            Firmar consentimiento
                          </Link>
                        )}
                        <button
                          className="min-h-11 rounded-lg border border-outline-variant px-3 py-1.5 font-semibold text-brand-600 hover:bg-brand-100"
                          onClick={() => verHistorial(mascota.id)}
                        >
                          {historial[mascota.id]
                            ? "Ocultar historial"
                            : "Ver historial de tratamientos"}
                        </button>
                      </div>

                      {/* Historial de Tratamientos */}
                      {cargandoHistorial[mascota.id] && (
                        <p className="mt-3 text-sm text-on-surface-variant">
                          Cargando historial…
                        </p>
                      )}
                      {historial[mascota.id] && (
                        <div className="mt-3 rounded-xl border border-outline-variant bg-brand-50 p-3">
                          <h5 className="mb-2 font-semibold text-on-surface">
                            Historial de Tratamientos
                          </h5>
                          {historial[mascota.id].length === 0 ? (
                            <p className="text-sm text-on-surface-variant">
                              Sin tratamientos registrados.
                            </p>
                          ) : (
                            <ul className="space-y-2">
                              {historial[mascota.id].map((t) => (
                                <li key={t.id} className="text-sm">
                                  <span className="font-semibold text-brand-700">
                                    {fmtFecha(t.fecha)}
                                  </span>{" "}
                                  <span className="text-on-surface">
                                    {t.tipo_servicio}
                                  </span>
                                  {t.personal && (
                                    <span className="text-on-surface-variant">
                                      {" "}
                                      · {t.personal}
                                    </span>
                                  )}
                                  <span
                                    className={`ml-1 rounded-full px-1.5 py-0.5 text-xs font-bold ${t.fuente === "ingreso" ? "bg-brand-100 text-brand-600" : "bg-warning-subtle text-on-surface"}`}
                                  >
                                    {t.fuente}
                                  </span>
                                  {t.notas && (
                                    <p className="mt-0.5 text-on-surface-variant">
                                      {t.notas}
                                    </p>
                                  )}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
            </ul>

            <div className="mt-4 flex flex-wrap gap-2 border-t border-outline-variant pt-3 text-sm">
              <button
                className="min-h-11 rounded-lg border border-brand-300 px-3 py-1.5 font-semibold text-brand-600 hover:bg-brand-100"
                onClick={async () =>
                  descargarJSON(
                    await exportarCliente(cliente.id),
                    `datos_${cliente.dni_nie}.json`,
                  )
                }
              >
                Exportar datos (portabilidad)
              </button>
              {confirmando === cliente.id ? (
                <span className="flex items-center gap-2">
                  <span className="font-semibold text-danger">
                    ¿Eliminar TODOS los datos de este cliente?
                  </span>
                  <button
                    className="min-h-11 rounded-lg bg-danger px-3 py-1.5 font-semibold text-white hover:opacity-90"
                    onClick={async () => eliminarCliente(cliente.id)}
                  >
                    Sí, eliminar
                  </button>
                  <button
                    className="min-h-11 rounded-lg border border-brand-300 px-3 py-1.5 font-semibold text-brand-600"
                    onClick={() => setConfirmando(null)}
                  >
                    Cancelar
                  </button>
                </span>
              ) : (
                <button
                  className="min-h-11 rounded-lg border border-danger/30 px-3 py-1.5 font-semibold text-danger hover:bg-danger-subtle"
                  onClick={() => setConfirmando(cliente.id)}
                >
                  Eliminar cliente (supresión)
                </button>
              )}
            </div>
          </Card>
        );
      })}
    </div>
  );
}
