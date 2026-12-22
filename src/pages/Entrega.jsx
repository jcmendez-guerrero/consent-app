import { useEffect, useMemo, useState } from "react";
import { useDirty } from "../contexts/DirtyContext";
import { Link, useNavigate, useParams } from "react-router-dom";
import QRCode from "qrcode";
import {
  useDB,
  useDBStatus,
  guardarVisita,
  consumirSesionFirma,
  fetchVisita,
  refetch,
} from "../lib/store";
import {
  CLAUSULAS_INGRESO,
  CUIDADOS_CHECKLIST,
  COMPORTAMIENTO_OPCIONES,
  URL_RESENA,
} from "../lib/legal";
import {
  horaAhora,
  calcularRecargo,
  calcularTotalVisita,
  fmtFecha,
} from "../lib/utils";
import { pdfVisita, pdfBlankEntrega } from "../lib/pdf";
import { usePaginaAbierta } from "../lib/paginaAbierta";
import {
  Card,
  Field,
  TextInput,
  PrimaryButton,
  Chip,
  Aviso,
  inputCls,
  Estado,
  Badge,
  ActionBar,
} from "../components/ui";
import PetSchematic from "../components/PetSchematic";
import TratamientoEntry from "../components/TratamientoEntry";
import DispositivoFirma from "../components/DispositivoFirma";

export default function Entrega() {
  const db = useDB();
  const { isLoading: cargandoDB, loadError: errorDB } = useDBStatus();
  const navigate = useNavigate();
  const { visitaId } = useParams();
  const { setDirty } = useDirty();
  const abierta = usePaginaAbierta();

  const abiertas = useMemo(
    () =>
      db.visitas
        .filter((v) => v.estado === "ingresada")
        .map((v) => {
          const mascota = db.mascotas.find((m) => m.id === v.mascota_id);
          const cliente =
            mascota && db.clientes.find((c) => c.id === mascota.cliente_id);
          return { visita: v, mascota, cliente };
        })
        .filter((x) => x.mascota && x.cliente),
    [db],
  );

  const actual = abiertas.find((x) => x.visita.id === visitaId);

  const [hallazgos, setHallazgos] = useState([]);
  const [cuidados, setCuidados] = useState([]);
  const [notasCuidado, setNotasCuidado] = useState("");
  const [horaAviso, setHoraAviso] = useState("");
  const [horaRecogida, setHoraRecogida] = useState("");
  const [comportamientoChips, setComportamientoChips] = useState([]);
  const [comportamientoNotas, setComportamientoNotas] = useState("");
  const [confirmPapel, setConfirmPapel] = useState(false);
  const [mostrarModalFirma, setMostrarModalFirma] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [qrDataUrl, setQrDataUrl] = useState(null);
  const [imprimiendo, setImprimiendo] = useState(false);
  const [errorImpresion, setErrorImpresion] = useState("");

  useEffect(() => {
    QRCode.toDataURL(URL_RESENA, { margin: 1, width: 240 })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(null));
  }, []);

  const { minutosExtra, recargo } = calcularRecargo(horaAviso, horaRecogida);
  const desglose = actual
    ? calcularTotalVisita({
        ...actual.visita,
        hora_aviso_recogida: horaAviso,
        hora_recogida: horaRecogida,
        recargo_demora: recargo,
      })
    : { base: 0, recargoDemora: 0, cargos: 0, total: 0 };
  const puedeGuardar = confirmPapel;

  function toggleCuidado(c) {
    setDirty(true);
    setCuidados((prev) =>
      prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c],
    );
  }

  function toggleComportamiento(c) {
    setDirty(true);
    setComportamientoChips((prev) =>
      prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c],
    );
  }

  function handleHallazgosChange(val) {
    setDirty(true);
    setHallazgos(val);
  }

  function handleNotasCuidadoChange(e) {
    setDirty(true);
    setNotasCuidado(e.target.value);
  }

  function handleHoraAvisoChange(e) {
    setDirty(true);
    setHoraAviso(e.target.value);
  }

  function handleHoraRecogidaChange(e) {
    setDirty(true);
    setHoraRecogida(e.target.value);
  }

  function handleComportamientoNotasChange(e) {
    setDirty(true);
    setComportamientoNotas(e.target.value);
  }

  function handleConfirmPapelChange(e) {
    setDirty(true);
    setConfirmPapel(e.target.checked);
  }

  function handleSetHoraAvisoNow() {
    setDirty(true);
    setHoraAviso(horaAhora());
  }

  function handleSetHoraRecogidaNow() {
    setDirty(true);
    setHoraRecogida(horaAhora());
  }

  async function imprimirBlanco() {
    if (imprimiendo) return;
    setImprimiendo(true);
    setErrorImpresion("");
    try {
      await pdfBlankEntrega();
    } catch (e) {
      setErrorImpresion("No se pudo generar la plantilla: " + (e.message || e));
    } finally {
      setImprimiendo(false);
    }
  }

  // Imprime lo que ya se ha rellenado en pantalla hasta ahora, sin necesidad de
  // completar ni cerrar la visita — útil para llevar el papel ya avanzado y
  // terminar de anotar a mano lo que falte.
  async function imprimirBorrador() {
    if (!actual || imprimiendo) return;
    setImprimiendo(true);
    setErrorImpresion("");
    try {
      await pdfVisita({
        cliente: actual.cliente,
        mascota: actual.mascota,
        visita: {
          ...(await fetchVisita(actual.visita.id)),
          hallazgos_entrega: hallazgos,
          cuidados_checklist: cuidados,
          notas_cuidado_entrega: notasCuidado,
          hora_aviso_listo: horaAviso,
          hora_recogida: horaRecogida,
          recargo_por_demora: recargo,
          comportamiento_chips: comportamientoChips,
          comportamiento_notas: comportamientoNotas,
          estado: "entregada",
        },
        clausulasIngreso: CLAUSULAS_INGRESO,
      });
    } catch (e) {
      setErrorImpresion("No se pudo generar el PDF: " + (e.message || e));
    } finally {
      setImprimiendo(false);
    }
  }

  async function guardar() {
    if (!puedeGuardar || guardando) return;
    setGuardando(true);
    setError("");
    try {
      const visita = {
        ...(await fetchVisita(actual.visita.id)),
        estado: "entregada",
        hallazgos_entrega: hallazgos,
        cuidados_checklist: cuidados,
        notas_cuidado_entrega: notasCuidado,
        hora_aviso_listo: horaAviso,
        hora_recogida: horaRecogida,
        recargo_por_demora: recargo,
        comportamiento_chips: comportamientoChips,
        comportamiento_notas: comportamientoNotas,
        firma_entrega: { tipo: "papel", data: null },
        firma_tienda_entrega: null,
      };
      await guardarVisita(visita);
      await pdfVisita({
        cliente: actual.cliente,
        mascota: actual.mascota,
        visita,
        clausulasIngreso: CLAUSULAS_INGRESO,
      });
      if (!abierta.current) return;
      setDirty(false);
      navigate("/");
    } catch (e) {
      console.error(e);
      setError("No se pudo cerrar la visita. Inténtalo de nuevo.");
    } finally {
      setGuardando(false);
    }
  }

  async function handleFirmaDigitalCompletada(resultado, sesionId) {
    if (!actual || guardando) return;
    setGuardando(true);
    setError("");
    try {
      const visita = {
        ...(await fetchVisita(actual.visita.id)),
        estado: "entregada",
        hallazgos_entrega: hallazgos,
        cuidados_checklist: cuidados,
        notas_cuidado_entrega: notasCuidado,
        hora_aviso_listo: horaAviso,
        hora_recogida: horaRecogida,
        recargo_por_demora: recargo,
        comportamiento_chips: comportamientoChips,
        comportamiento_notas: comportamientoNotas,
        firma_entrega: { tipo: "digital", data: resultado.firma_tutor },
        firma_tienda_entrega: resultado.firma_tienda,
      };

      // Primero se guarda; la sesión solo se consume si el guardado ha ido bien,
      // para no perder la firma si falla la base de datos.
      await guardarVisita(visita);
      await consumirSesionFirma(sesionId).catch(() => {});
      await pdfVisita({
        cliente: actual.cliente,
        mascota: actual.mascota,
        visita,
        clausulasIngreso: CLAUSULAS_INGRESO,
      });
      if (!abierta.current) return;
      setDirty(false);
      navigate("/");
    } catch (e) {
      console.error(e);
      setError(
        "No se pudo cerrar la visita tras la firma digital: " +
          (e.message || e),
      );
    } finally {
      setGuardando(false);
      setMostrarModalFirma(false);
    }
  }

  if (!actual) {
    return (
      <div className="space-y-5">
        <div>
          <Badge>Paso 3</Badge>
          <h1 className="font-display text-2xl font-bold text-on-surface">
            Ficha de entrega de la mascota
          </h1>
          <p className="text-sm text-on-surface-variant">
            Selecciona la visita abierta que quieres cerrar.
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
        <Card
          title="Imprimir ficha en blanco"
          subtitle="Para rellenar la entrega a mano cuando aún no hay una visita abierta que cerrar."
        >
          <button
            type="button"
            onClick={imprimirBlanco}
            disabled={imprimiendo}
            className="min-h-11 rounded-lg border border-brand-300 px-3 py-1.5 text-sm font-semibold text-brand-600 hover:bg-brand-100 disabled:opacity-50"
          >
            Imprimir ficha de entrega en blanco
          </button>
          {errorImpresion && (
            <div className="mt-3">
              <Aviso tipo="error">{errorImpresion}</Aviso>
            </div>
          )}
        </Card>
        <Card title="Visitas abiertas">
          {abiertas.length === 0 ? (
            <Aviso tipo="info">
              No hay visitas abiertas. Registra primero un{" "}
              <Link to="/ingreso" className="font-bold underline">
                ingreso
              </Link>
              .
            </Aviso>
          ) : (
            <ul className="space-y-2">
              {abiertas.map(({ visita, mascota, cliente }) => (
                <li key={visita.id}>
                  <Link
                    to={`/entrega/${visita.id}`}
                    className="min-h-11 block rounded-lg border border-outline-variant bg-surface-white px-4 py-3 transition hover:bg-brand-50"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-on-surface">
                        {mascota.nombre}
                      </span>
                      <span className="text-sm text-on-surface-variant">
                        {fmtFecha(visita.fecha)} · ingreso {visita.hora_ingreso}
                      </span>
                    </div>
                    <div className="text-sm text-brand-600">
                      {cliente.nombre_apellidos} ·{" "}
                      {(visita.servicios || []).join(", ")}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <Badge>Paso 3</Badge>
        <h1 className="font-display text-2xl font-bold text-on-surface">
          Entrega de {actual.mascota.nombre}
          <span className="ml-3 text-base font-normal text-on-surface-variant">
            {actual.cliente.nombre_apellidos} · visita del{" "}
            {fmtFecha(actual.visita.fecha)}
          </span>
        </h1>
        <p className="text-sm text-on-surface-variant">
          Servicios: {(actual.visita.servicios || []).join(", ")} · Precio
          acordado: {actual.visita.precio ? `${actual.visita.precio} €` : "—"}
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

      <Card title="Imprimir ficha">
        <Aviso tipo="info">
          Puedes imprimir esta ficha ahora mismo, con el esquema de la mascota
          en blanco para rellenarlo a mano, o continuar y rellenarlo
          digitalmente más abajo antes de imprimir.
        </Aviso>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={imprimirBorrador}
            disabled={imprimiendo}
            className="min-h-11 rounded-lg border border-brand-300 px-3 py-1.5 text-sm font-semibold text-brand-600 hover:bg-brand-100 disabled:opacity-50"
          >
            Imprimir ficha
          </button>
        </div>
        {errorImpresion && (
          <div className="mt-3">
            <Aviso tipo="error">{errorImpresion}</Aviso>
          </div>
        )}
      </Card>

      <Card
        title="Estado de la mascota en la entrega"
        subtitle="Los hallazgos del ingreso se muestran en gris como referencia. Marca en color los hallazgos nuevos de la entrega."
      >
        <PetSchematic
          especie={actual.mascota?.especie}
          hallazgos={hallazgos}
          onChange={handleHallazgosChange}
          referencia={actual.visita.hallazgos_ingreso || []}
          svgIdPrefix="entrega"
        />
      </Card>

      <Card title="Cuidados a tener en cuenta">
        <div className="flex flex-wrap gap-2">
          {CUIDADOS_CHECKLIST.map((c) => (
            <Chip
              key={c}
              active={cuidados.includes(c)}
              onClick={() => toggleCuidado(c)}
            >
              {c}
            </Chip>
          ))}
        </div>
        <div className="mt-4">
          <Field label="Otras indicaciones para el tutor">
            <textarea
              className={inputCls}
              rows={2}
              value={notasCuidado}
              onChange={handleNotasCuidadoChange}
              placeholder="p. ej. aplicar loción calmante en la zona marcada durante 3 días…"
            />
          </Field>
        </div>
      </Card>

      <Card
        title="Evaluación del comportamiento (personal)"
        subtitle="Valoración de la peluquera durante el servicio."
      >
        <div className="flex flex-wrap gap-2">
          {COMPORTAMIENTO_OPCIONES.map((c) => (
            <Chip
              key={c}
              active={comportamientoChips.includes(c)}
              onClick={() => toggleComportamiento(c)}
            >
              {c}
            </Chip>
          ))}
        </div>
        <div className="mt-4">
          <Field label="Notas del personal">
            <textarea
              className={inputCls}
              rows={2}
              value={comportamientoNotas}
              onChange={handleComportamientoNotasChange}
              placeholder="Observaciones sobre el comportamiento durante el servicio…"
            />
          </Field>
        </div>
      </Card>

      <Card
        title="Horarios y recargo por demora"
        subtitle="Margen de cortesía: 60 minutos desde el aviso. Después, 15 € por hora o fracción."
      >
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label='Hora de aviso "mascota lista"'>
            <div className="flex gap-2">
              <TextInput
                type="time"
                value={horaAviso}
                onChange={handleHoraAvisoChange}
              />
              <button
                type="button"
                onClick={handleSetHoraAvisoNow}
                className="shrink-0 rounded-xl border border-brand-300 px-3 text-sm font-semibold text-brand-600 hover:bg-brand-100"
              >
                Ahora
              </button>
            </div>
          </Field>
          <Field label="Hora de recogida real">
            <div className="flex gap-2">
              <TextInput
                type="time"
                value={horaRecogida}
                onChange={handleHoraRecogidaChange}
              />
              <button
                type="button"
                onClick={handleSetHoraRecogidaNow}
                className="shrink-0 rounded-xl border border-brand-300 px-3 text-sm font-semibold text-brand-600 hover:bg-brand-100"
              >
                Ahora
              </button>
            </div>
          </Field>
          <div className="flex items-end">
            {horaAviso && horaRecogida && (
              <div
                className={`w-full rounded-xl px-4 py-3 text-center font-bold ${
                  recargo > 0
                    ? "bg-warning-subtle text-on-surface"
                    : "bg-success-subtle text-success"
                }`}
              >
                {recargo > 0
                  ? `Recargo: ${recargo} € (${minutosExtra} min extra)`
                  : "Sin recargo"}
              </div>
            )}
          </div>
        </div>

        {/* Desglose total inline (Constitution III & SC-008) */}
        {actual && (
          <div className="mt-5 border-t border-outline-variant pt-4">
            <h3 className="text-xs font-bold text-brand-700 uppercase tracking-wide mb-2">
              Desglose contractual del importe final
            </h3>
            <div className="rounded-xl border border-outline-variant bg-brand-50/50 p-4 space-y-2 text-sm tabular-nums">
              <div className="flex justify-between">
                <span className="text-brand-700">
                  {actual.visita.interrumpida
                    ? `Base retenida (interrupción: ${actual.visita.interrupcion_motivo || "servicio interrumpido"}):`
                    : "Precio base acordado:"}
                </span>
                <span className="font-semibold text-on-surface">
                  {desglose.base.toFixed(2)} €
                </span>
              </div>

              {(actual.visita.cargos || [])
                .filter(
                  (c) =>
                    c.respuesta === "acordado_ingreso" ||
                    c.respuesta === "aceptado",
                )
                .map((c) => (
                  <div
                    key={c.id}
                    className="flex justify-between text-xs text-brand-700"
                  >
                    <span>
                      +{" "}
                      {c.tipo === "manipulacion"
                        ? "Recargo manipulación difícil"
                        : c.tipo === "parasitos"
                          ? `Tratamiento antiparasitario (${c.descripcion})`
                          : `Tratamiento médico (${c.descripcion})`}
                      :
                    </span>
                    <span className="font-semibold text-on-surface">
                      {Number(c.importe).toFixed(2)} €
                    </span>
                  </div>
                ))}

              {recargo > 0 && (
                <div className="flex items-center justify-between text-xs text-on-surface font-semibold">
                  <span className="flex items-center gap-2">
                    <Badge tipo="warning">Demora</Badge>+ Recargo por demora (
                    {minutosExtra} min extra):
                  </span>
                  <span>{recargo.toFixed(2)} €</span>
                </div>
              )}

              <div className="flex justify-between pt-2 border-t border-outline-variant text-base font-bold text-on-surface">
                <span>TOTAL A COBRAR:</span>
                <span>{desglose.total.toFixed(2)} €</span>
              </div>
            </div>
          </div>
        )}
      </Card>

      <Card title="Imprimir ficha con los datos ya rellenados">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={imprimirBorrador}
            disabled={imprimiendo}
            className="min-h-11 rounded-lg border border-brand-300 px-3 py-1.5 text-sm font-semibold text-brand-600 hover:bg-brand-100 disabled:opacity-50"
          >
            Imprimir ficha
          </button>
        </div>
        {errorImpresion && (
          <div className="mt-3">
            <Aviso tipo="error">{errorImpresion}</Aviso>
          </div>
        )}
      </Card>

      <Card
        title="Recibí conforme"
        subtitle="Firma del tutor al recoger la mascota, como constancia de la entrega y de haber recibido las indicaciones de cuidado."
      >
        <Aviso tipo="info">
          Puedes solicitar la firma digital con el móvil del tutor o en la
          tablet de la tienda, o registrar la firma manual en papel.
        </Aviso>
        <div className="mt-4">
          <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-brand-300 bg-brand-50 p-4 font-semibold text-on-surface">
            <input
              type="checkbox"
              checked={confirmPapel}
              onChange={handleConfirmPapelChange}
              className="h-6 w-6 accent-brand-600"
            />
            Confirmo que el tutor firmará la ficha impresa de forma manual al
            recoger a la mascota (solo para flujo en papel).
          </label>
        </div>
        <ActionBar>
          {error && (
            <div className="mt-3">
              <Aviso tipo="error">{error}</Aviso>
            </div>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <PrimaryButton
              onClick={() => setMostrarModalFirma(true)}
              disabled={guardando}
            >
              📱 Firmar en móvil o tablet (código QR)
            </PrimaryButton>
            <button
              type="button"
              onClick={guardar}
              disabled={!puedeGuardar || guardando}
              className="min-h-11 rounded-lg border border-brand-300 bg-surface-white px-5 py-3 text-base font-semibold text-brand-700 transition hover:bg-brand-50 disabled:opacity-50"
            >
              {guardando
                ? "Guardando…"
                : "Registrar entrega en papel y generar PDF"}
            </button>
            {!confirmPapel && (
              <span className="text-sm text-on-surface-variant">
                Confirma la firma en papel si usas el formato impreso.
              </span>
            )}
          </div>
        </ActionBar>
      </Card>

      <Card
        title="Historial de Tratamientos"
        subtitle="Registra el servicio de entrega para que quede constancia en el historial de la mascota."
      >
        <div onChange={() => setDirty(true)}>
          <TratamientoEntry
            mascotaId={actual.mascota.id}
            visitaId={actual.visita.id}
            fuente="entrega"
          />
        </div>
      </Card>

      <Card
        title="Pide una reseña"
        subtitle="Muestra este código al tutor para que pueda dejar una reseña."
      >
        {qrDataUrl ? (
          <div className="flex flex-col items-center gap-2">
            <img
              src={qrDataUrl}
              alt="Código QR para dejar una reseña"
              className="h-40 w-40"
            />
            <p className="text-sm text-on-surface-variant">
              Escanéalo con la cámara del móvil
            </p>
          </div>
        ) : (
          <p className="text-sm text-on-surface-variant">
            Generando código QR…
          </p>
        )}
      </Card>

      {mostrarModalFirma && (
        <DispositivoFirma
          tipo="entrega"
          payload={{
            cliente: actual.cliente,
            mascota: actual.mascota,
            servicios: actual.visita.servicios,
            precio: actual.visita.precio,
            hora_aviso_listo: horaAviso,
            hora_recogida: horaRecogida,
            minutos_demora: minutosExtra,
            recargo_por_demora: recargo,
            total: desglose.total,
            cuidados_checklist: cuidados,
            notas_cuidado_entrega: notasCuidado,
          }}
          onFirmada={handleFirmaDigitalCompletada}
          onUsarPapel={() => setMostrarModalFirma(false)}
          onCerrar={() => setMostrarModalFirma(false)}
        />
      )}
    </div>
  );
}
