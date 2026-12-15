import { useEffect, useState, useRef } from "react";
import { useParams } from "react-router-dom";
import {
  obtenerSesionTablet,
  enviarFirmaTablet,
  cancelarFirmaTablet,
} from "../lib/store";
import {
  CLAUSULAS_CONSENTIMIENTO,
  CLAUSULAS_INGRESO,
  CLAUSULA_IMAGENES,
  CLAUSULA_COMUNICACIONES,
  CLAUSULA_FIRMA_UNICA,
  LEGAL_VERSION,
  hashesConsentimiento,
  hashTexto,
  textoLegalCompleto,
  RESUMEN_TERMINOS,
  RESUMEN_RGPD,
  RESUMEN_IMAGENES,
  RESUMEN_CONDICIONES_INGRESO,
  clausulasTerminos,
} from "../lib/legal";
import BloqueAceptacion from "../components/BloqueAceptacion";
import SignaturePad from "../components/SignaturePad";
import { Aviso, PrimaryButton, Estado } from "../components/ui";

export default function FirmaRemota() {
  const { token } = useParams();

  const [cargando, setCargando] = useState(true);
  const [sesion, setSesion] = useState(null);
  const [paso, setPaso] = useState("revision"); // revision, firma_tutor, traspaso, firma_tienda, gracias, caducada
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  // Decisiones del tutor
  const [decisionTerminos, setDecisionTerminos] = useState(null); // 'acepta' | 'rechaza'
  const [decisionRgpd, setDecisionRgpd] = useState(null);
  const [autorizaFotos, setAutorizaFotos] = useState(false);
  const [autorizaComunicaciones, setAutorizaComunicaciones] = useState(false);
  const [decisionCondiciones, setDecisionCondiciones] = useState(null); // solo ingreso combinado

  // Firmas
  const [firmaTutor, setFirmaTutor] = useState(null);
  const [firmaTienda, setFirmaTienda] = useState(null);

  const heartbeatRef = useRef(null);

  useEffect(() => {
    let activo = true;

    async function cargar() {
      try {
        const data = await obtenerSesionTablet(token);
        if (!activo) return;
        setSesion(data);
        setCargando(false);
      } catch (err) {
        if (!activo) return;
        setCargando(false);
        setPaso("caducada");
      }
    }

    cargar();

    // Heartbeat cada 15 segundos para deslizar expira_en mientras esté abierta
    heartbeatRef.current = setInterval(() => {
      obtenerSesionTablet(token).catch(() => {
        clearInterval(heartbeatRef.current);
        setPaso("caducada");
      });
    }, 15000);

    return () => {
      activo = false;
      if (heartbeatRef.current) clearInterval(heartbeatRef.current);
    };
  }, [token]);

  async function handleCancelar() {
    if (heartbeatRef.current) clearInterval(heartbeatRef.current);
    try {
      await cancelarFirmaTablet(token);
    } catch (_) {
      // Ignorar fallo al cancelar
    }
    setPaso("caducada");
  }

  async function handleEnviar() {
    setError("");
    setEnviando(true);
    try {
      const payload = sesion.payload || {};
      let legalHashes = {};
      let decisiones = {};

      if (sesion.tipo === "ingreso_combinado") {
        legalHashes = {
          ...(await hashesConsentimiento({
            excluyeRgpd: payload.excluyeRgpd,
            incluyeFirmaUnica: true,
          })),
          condiciones: await hashTexto(textoLegalCompleto(CLAUSULAS_INGRESO)),
        };
        decisiones = {
          terminos: decisionTerminos,
          ...(!payload.excluyeRgpd && { rgpd: decisionRgpd }),
          fotos: autorizaFotos,
          comunicaciones: autorizaComunicaciones,
          condiciones: decisionCondiciones,
        };
      } else if (sesion.tipo === "consentimiento") {
        legalHashes = await hashesConsentimiento({
          excluyeRgpd: payload.excluyeRgpd,
        });
        decisiones = {
          terminos: decisionTerminos,
          rgpd: payload.excluyeRgpd ? "acepta" : decisionRgpd,
          fotos: autorizaFotos,
          comunicaciones: autorizaComunicaciones,
        };
      } else if (sesion.tipo === "entrega") {
        legalHashes = { entrega: "conforme" };
        decisiones = {
          entrega_conforme: decisionTerminos || "acepta",
        };
      } else {
        // Ingreso
        const condicionesHash = await hashTexto(
          textoLegalCompleto(CLAUSULAS_INGRESO),
        );
        legalHashes = { condiciones: condicionesHash };
        decisiones = { condiciones: decisionTerminos };
      }

      await enviarFirmaTablet(token, {
        legal_version: LEGAL_VERSION,
        legal_hashes: legalHashes,
        decisiones,
        firma_tutor: firmaTutor,
        firma_tienda: firmaTienda,
      });

      if (heartbeatRef.current) clearInterval(heartbeatRef.current);
      setPaso("gracias");
    } catch (err) {
      setError(err.message || "Error al enviar la firma");
    } finally {
      setEnviando(false);
    }
  }

  if (cargando) {
    return (
      <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center p-4">
        <Estado tipo="cargando" mensaje="Cargando documento para firma…" />
      </div>
    );
  }

  if (paso === "caducada") {
    return (
      <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center p-4">
        <div className="w-full max-w-sm rounded-xl bg-surface-white p-6 text-center shadow-lg border border-outline-variant">
          <div className="text-4xl text-on-surface mb-2">⏱️</div>
          <h2 className="font-display text-lg font-bold text-on-surface">
            Sesión no disponible
          </h2>
          <p className="mt-2 text-xs text-on-surface-variant">
            Esta sesión de firma ha caducado, ha sido cancelada o ya ha sido
            completada. Por seguridad, no se muestran datos personales.
          </p>
        </div>
      </div>
    );
  }

  if (paso === "gracias") {
    return (
      <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center p-4">
        <div className="w-full max-w-sm rounded-xl bg-surface-white p-8 text-center shadow-xl border border-outline-variant">
          <div className="text-5xl text-success mb-3">✓</div>
          <h2 className="font-display text-xl font-bold text-on-surface">
            ¡Muchas gracias!
          </h2>
          <p className="mt-2 text-sm text-brand-600">
            El documento ha sido firmado y transferido al mostrador
            correctamente.
          </p>
          <p className="mt-4 text-xs font-semibold text-on-surface-variant">
            Ya puedes devolver el dispositivo al personal de la tienda.
          </p>
        </div>
      </div>
    );
  }

  const payload = sesion.payload || {};
  const esConsentimiento = sesion.tipo === "consentimiento";
  const esEntrega = sesion.tipo === "entrega";
  const esCombinada = sesion.tipo === "ingreso_combinado";
  const entrada = payload.entrada || {};
  const tratamientosPrevios = entrada.tratamientos_previos || [];
  const totalPresupuestado =
    (Number(entrada.precio) || 0) +
    tratamientosPrevios.reduce((s, t) => s + (Number(t.importe) || 0), 0);
  const todasRespondidas = esCombinada
    ? !!decisionTerminos &&
      !!decisionCondiciones &&
      (payload.excluyeRgpd || !!decisionRgpd)
    : esConsentimiento
      ? !!decisionTerminos && (payload.excluyeRgpd || !!decisionRgpd)
      : !!decisionTerminos;

  return (
    <div className="min-h-[calc(100vh-4rem)] p-4 sm:p-6 flex flex-col justify-between">
      <div className="mx-auto w-full max-w-2xl space-y-5">
        {/* Cabecera mínima */}
        <div className="rounded-xl border border-outline-variant bg-surface-white p-4 shadow-sm flex items-center justify-between">
          <div>
            <h1 className="font-display text-base font-bold text-on-surface">
              {esCombinada
                ? "Consentimiento e ingreso: firma única · DermoSpa"
                : esConsentimiento
                  ? "Consentimiento informado · DermoSpa"
                  : esEntrega
                    ? "Ficha de entrega y salida · DermoSpa"
                    : "Ficha de ingreso · DermoSpa"}
            </h1>
            <p className="text-xs text-on-surface-variant">
              Tutor: <strong>{payload.cliente?.nombre_apellidos || "—"}</strong>{" "}
              · Mascota: <strong>{payload.mascota?.nombre || "—"}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={handleCancelar}
            className="min-h-11 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-outline-variant px-3 py-1.5 text-xs font-semibold text-brand-600 hover:bg-brand-50"
          >
            Cancelar
          </button>
        </div>

        {error && paso !== "firma_tienda" && (
          <Aviso tipo="error">{error}</Aviso>
        )}

        {/* PASO 1: REVISIÓN DE CONDICIONES Y DECISIONES */}
        {paso === "revision" && (
          <div className="space-y-4">
            {esCombinada ? (
              <>
                <div className="rounded-xl border border-outline-variant bg-surface-white p-4 text-sm space-y-1.5">
                  <div className="font-bold text-base text-on-surface">
                    Resumen del ingreso
                  </div>
                  <p>
                    <strong>Servicios:</strong>{" "}
                    {(entrada.servicios || []).join(", ") || "Dermospa"}
                  </p>
                  <p>
                    <strong>Precio base:</strong> {entrada.precio} € ·{" "}
                    <strong>Duración estimada:</strong>{" "}
                    {entrada.duracion_estimada_min} min
                  </p>
                  {entrada.comportamiento_declarado && (
                    <p className="text-brand-600 font-semibold">
                      ✓ El tutor ha comunicado condición o comportamiento
                      especial.
                    </p>
                  )}
                  {tratamientosPrevios.length > 0 && (
                    <ul className="space-y-0.5 border-t border-outline-variant pt-1.5">
                      {tratamientosPrevios.map((t, i) => (
                        <li key={i}>
                          <strong>Tratamiento acordado:</strong> {t.descripcion}{" "}
                          · {Number(t.importe)} €
                        </li>
                      ))}
                    </ul>
                  )}
                  <p className="border-t border-outline-variant pt-1.5 font-bold text-on-surface">
                    Total presupuestado: {totalPresupuestado} €
                  </p>
                </div>

                <div className="space-y-1">
                  <span className="text-xs font-bold text-brand-600 uppercase tracking-wide">
                    1 · Condiciones de prestación del servicio
                  </span>
                  <BloqueAceptacion
                    titulo="Términos y condiciones del servicio (Cláusulas 1 a 5)"
                    resumen={RESUMEN_TERMINOS}
                    clausulas={clausulasTerminos()}
                    valor={decisionTerminos}
                    onChange={setDecisionTerminos}
                  />
                </div>

                <div className="space-y-2 pt-1">
                  <span className="text-xs font-bold text-brand-600 uppercase tracking-wide">
                    2 · Protección de datos personales (RGPD) y avisos
                  </span>
                  {!payload.excluyeRgpd && (
                    <BloqueAceptacion
                      titulo="Protección de datos (RGPD / LOPDGDD)"
                      resumen={RESUMEN_RGPD}
                      clausulas={[
                        CLAUSULAS_CONSENTIMIENTO.find((c) => c.id === "rgpd"),
                      ]}
                      valor={decisionRgpd}
                      onChange={setDecisionRgpd}
                    />
                  )}
                  <BloqueAceptacion
                    titulo={CLAUSULA_COMUNICACIONES.titulo}
                    resumen="Consentimiento opcional para recibir avisos y comunicaciones por WhatsApp o email."
                    clausulas={[CLAUSULA_COMUNICACIONES]}
                    valor={autorizaComunicaciones}
                    onChange={setAutorizaComunicaciones}
                    opcional={true}
                  />
                </div>

                <div className="space-y-1 pt-1">
                  <span className="text-xs font-bold text-brand-600 uppercase tracking-wide">
                    3 · Fotografías y redes sociales (opcional)
                  </span>
                  <BloqueAceptacion
                    titulo={CLAUSULA_IMAGENES.titulo}
                    resumen={RESUMEN_IMAGENES}
                    clausulas={[CLAUSULA_IMAGENES]}
                    valor={autorizaFotos}
                    onChange={setAutorizaFotos}
                    opcional={true}
                  />
                </div>

                <div className="space-y-2 pt-1">
                  <span className="text-xs font-bold text-brand-600 uppercase tracking-wide">
                    4 · Condiciones de ingreso y firma única
                  </span>
                  <div className="rounded-xl border border-outline-variant bg-brand-50/50 p-4 text-sm text-brand-700">
                    <div className="font-bold text-on-surface">
                      {CLAUSULA_FIRMA_UNICA.titulo}
                    </div>
                    <p className="mt-1">{CLAUSULA_FIRMA_UNICA.texto}</p>
                  </div>
                  <BloqueAceptacion
                    titulo="Condiciones de ingreso"
                    resumen={RESUMEN_CONDICIONES_INGRESO}
                    clausulas={CLAUSULAS_INGRESO}
                    valor={decisionCondiciones}
                    onChange={setDecisionCondiciones}
                  />
                </div>
              </>
            ) : esConsentimiento ? (
              <>
                <div className="space-y-1">
                  <span className="text-xs font-bold text-brand-600 uppercase tracking-wide">
                    1 · Condiciones de prestación del servicio
                  </span>
                  <BloqueAceptacion
                    titulo="Términos y condiciones del servicio (Cláusulas 1 a 5)"
                    resumen={RESUMEN_TERMINOS}
                    clausulas={clausulasTerminos()}
                    valor={decisionTerminos}
                    onChange={setDecisionTerminos}
                  />
                </div>

                <div className="space-y-2 pt-1">
                  <span className="text-xs font-bold text-brand-600 uppercase tracking-wide">
                    2 · Protección de datos personales (RGPD) y avisos
                  </span>
                  {!payload.excluyeRgpd && (
                    <BloqueAceptacion
                      titulo="Protección de datos (RGPD / LOPDGDD)"
                      resumen={RESUMEN_RGPD}
                      clausulas={[
                        CLAUSULAS_CONSENTIMIENTO.find((c) => c.id === "rgpd"),
                      ]}
                      valor={decisionRgpd}
                      onChange={setDecisionRgpd}
                    />
                  )}

                  <BloqueAceptacion
                    titulo={CLAUSULA_COMUNICACIONES.titulo}
                    resumen="Consentimiento opcional para recibir avisos y comunicaciones por WhatsApp o email."
                    clausulas={[CLAUSULA_COMUNICACIONES]}
                    valor={autorizaComunicaciones}
                    onChange={setAutorizaComunicaciones}
                    opcional={true}
                  />
                </div>

                <div className="space-y-1 pt-1">
                  <span className="text-xs font-bold text-brand-600 uppercase tracking-wide">
                    3 · Fotografías y redes sociales (opcional)
                  </span>
                  <BloqueAceptacion
                    titulo={CLAUSULA_IMAGENES.titulo}
                    resumen={RESUMEN_IMAGENES}
                    clausulas={[CLAUSULA_IMAGENES]}
                    valor={autorizaFotos}
                    onChange={setAutorizaFotos}
                    opcional={true}
                  />
                </div>
              </>
            ) : esEntrega ? (
              <>
                <div className="rounded-xl border border-outline-variant bg-surface-white p-4 text-xs space-y-1.5">
                  <div className="font-bold text-sm text-on-surface">
                    Resumen del servicio y recogida
                  </div>
                  <p>
                    <strong>Servicios:</strong>{" "}
                    {(payload.servicios || []).join(", ") || "DermoSpa"}
                  </p>
                  {payload.hora_aviso_listo && (
                    <p>
                      <strong>Aviso &quot;mascota lista&quot;:</strong>{" "}
                      {payload.hora_aviso_listo} ·{" "}
                      <strong>Hora de recogida:</strong>{" "}
                      {payload.hora_recogida || "En curso"}
                    </p>
                  )}
                  {payload.recargo_por_demora > 0 && (
                    <p className="text-on-surface font-semibold">
                      ⚠️ Demora de recogida: recargo de{" "}
                      {payload.recargo_por_demora} € aplicado.
                    </p>
                  )}
                  <p className="text-sm font-bold text-on-surface pt-1 border-t border-outline-variant">
                    Total a abonar: {payload.total ?? payload.precio} €
                  </p>
                </div>

                {((payload.cuidados_checklist &&
                  payload.cuidados_checklist.length > 0) ||
                  payload.notas_cuidado_entrega) && (
                  <div className="rounded-xl border border-outline-variant bg-brand-50/50 p-4 text-xs space-y-2">
                    <div className="font-bold text-on-surface">
                      Cuidados posteriores recomendados
                    </div>
                    {payload.cuidados_checklist &&
                      payload.cuidados_checklist.length > 0 && (
                        <ul className="space-y-1">
                          {payload.cuidados_checklist.map((c) => (
                            <li
                              key={c}
                              className="flex items-center gap-1.5 text-brand-700"
                            >
                              <span className="text-success font-bold">✓</span>{" "}
                              {c}
                            </li>
                          ))}
                        </ul>
                      )}
                    {payload.notas_cuidado_entrega && (
                      <p className="text-brand-600 italic">
                        Indicaciones: {payload.notas_cuidado_entrega}
                      </p>
                    )}
                  </div>
                )}

                <BloqueAceptacion
                  titulo="Recibí conforme y cuidados posteriores"
                  resumen="Declaro recibir a mi mascota conforme con los servicios prestados y haber sido informado/a de las recomendaciones de cuidado."
                  clausulas={[
                    {
                      id: "recibi_conforme",
                      titulo:
                        "Recepción de la mascota y conformidad del servicio",
                      texto:
                        "El/La tutor/a declara recibir al animal en perfecto estado aparente y en conformidad con los servicios de peluquería y spa realizados, habiendo recibido las indicaciones y pautas de cuidado recomendadas.",
                    },
                  ]}
                  valor={decisionTerminos}
                  onChange={setDecisionTerminos}
                  textoAcepta="Acepto y recibo conforme"
                  textoRechaza="No conforme"
                />
              </>
            ) : (
              <>
                <div className="rounded-xl border border-outline-variant bg-surface-white p-4 text-xs space-y-1">
                  <p>
                    <strong>Servicios:</strong>{" "}
                    {(payload.servicios || []).join(", ") || "Dermospa"}
                  </p>
                  <p>
                    <strong>Precio base:</strong> {payload.precio} € ·{" "}
                    <strong>Duración estimada:</strong>{" "}
                    {payload.duracion_estimada_min ||
                      payload.duracionEstimadaMin}{" "}
                    min
                  </p>
                  {payload.comportamiento_declarado && (
                    <p className="text-brand-600 font-semibold">
                      ✓ El tutor ha comunicado condición o comportamiento
                      especial.
                    </p>
                  )}
                </div>

                <BloqueAceptacion
                  titulo="Condiciones de ingreso"
                  resumen={RESUMEN_CONDICIONES_INGRESO}
                  clausulas={CLAUSULAS_INGRESO}
                  valor={decisionTerminos}
                  onChange={setDecisionTerminos}
                />
              </>
            )}

            <div className="pt-2 flex justify-end">
              <PrimaryButton
                onClick={() => setPaso("firma_tutor")}
                disabled={!todasRespondidas}
              >
                Continuar a la firma →
              </PrimaryButton>
            </div>
          </div>
        )}

        {/* PASO 2: FIRMA DEL TUTOR */}
        {paso === "firma_tutor" && (
          <div className="rounded-xl border border-outline-variant bg-surface-white p-5 shadow-sm space-y-4">
            <h3 className="font-display font-bold text-base text-on-surface">
              Paso 1 de 2: Firma del tutor
            </h3>
            <p className="text-xs text-on-surface-variant">
              Por favor, firma en el recuadro a continuación para confirmar las
              declaraciones y autorizaciones anteriores:
            </p>
            <SignaturePad
              label="Firma del tutor / propietario"
              onChange={setFirmaTutor}
              height={190}
            />
            <div className="flex justify-between pt-2">
              <button
                type="button"
                onClick={() => setPaso("revision")}
                className="min-h-11 text-xs font-semibold text-brand-600 hover:underline py-2"
              >
                ← Volver a revisar
              </button>
              <PrimaryButton
                onClick={() => setPaso("traspaso")}
                disabled={!firmaTutor}
              >
                Continuar y entregar dispositivo →
              </PrimaryButton>
            </div>
          </div>
        )}

        {/* PASO 3: TRASPASO AL PERSONAL DE LA TIENDA */}
        {paso === "traspaso" && (
          <div className="rounded-xl border border-outline-variant bg-surface-white p-8 shadow-sm text-center space-y-4">
            <div className="text-4xl">🤝</div>
            <h3 className="font-display text-lg font-bold text-on-surface">
              Entrega el dispositivo al personal
            </h3>
            <p className="text-sm text-brand-600">
              Gracias. Por favor, entrega ahora el móvil o tablet a la persona
              responsable de Mundo Mascotix para completar la firma del
              establecimiento.
            </p>
            <div className="pt-4">
              <button
                type="button"
                onClick={() => setPaso("firma_tienda")}
                className="min-h-11 rounded-lg bg-brand-600 px-6 py-3.5 text-sm font-semibold text-white shadow hover:bg-brand-700"
              >
                Soy personal de Mundo Mascotix →
              </button>
            </div>
          </div>
        )}

        {/* PASO 4: FIRMA DE LA TIENDA Y ENVÍO */}
        {paso === "firma_tienda" && (
          <div className="rounded-xl border border-outline-variant bg-surface-white p-5 shadow-sm space-y-4">
            <h3 className="font-display font-bold text-base text-on-surface">
              Paso 2 de 2: Firma de Mundo Mascotix
            </h3>
            <p className="text-xs text-on-surface-variant">
              Firma del representante del centro para validar y completar el
              documento:
            </p>
            <SignaturePad
              label="Firma Mundo Mascotix (representante)"
              onChange={setFirmaTienda}
              height={190}
            />
            {error && <Aviso tipo="error">{error}</Aviso>}
            <div className="flex justify-between pt-2">
              <button
                type="button"
                onClick={() => setPaso("traspaso")}
                className="min-h-11 text-xs font-semibold text-brand-600 hover:underline py-2"
              >
                ← Volver
              </button>
              <PrimaryButton
                onClick={handleEnviar}
                disabled={!firmaTienda || enviando}
              >
                {enviando ? "Enviando…" : "Finalizar y enviar al mostrador"}
              </PrimaryButton>
            </div>
          </div>
        )}
      </div>

      <footer className="mt-8 text-center text-xs text-on-surface-variant">
        DermoSpa Veterinario · Mundo Mascotix
      </footer>
    </div>
  );
}
