import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  consentimientoVigente,
  ultimoConsentimiento,
  revocarConsentimiento,
  eliminarCliente,
  exportarCliente,
  fetchConsentimiento,
  getDB,
  refetch,
} from "../lib/store";
import {
  CLAUSULAS_CONSENTIMIENTO,
  CLAUSULA_IMAGENES,
  CLAUSULA_COMUNICACIONES,
} from "../lib/legal";
import { descargarJSON, fmtFecha } from "../lib/utils";
import { pdfConsentimiento } from "../lib/pdf";
import {
  Aviso,
  Badge,
  Card,
  DialogoConfirmar,
  Estado,
  SecondaryButton,
} from "./ui";
import Icon from "./Icon";

const ENLACE =
  "inline-flex min-h-11 items-center rounded font-semibold text-brand-700 underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300";
const BOTON_PELIGRO = "border-danger/30 text-danger hover:bg-danger-subtle";

// Estado del consentimiento de una mascota, en palabras (data-model.md de la spec 013).
// `vigente` es el consentimiento activo, o null si la mascota no tiene ninguno.
export function estadoConsentimiento(db, mascotaId) {
  const vigente = consentimientoVigente(db, mascotaId);
  if (vigente)
    return {
      vigente,
      tipo: "ok",
      texto: `Consentimiento del ${fmtFecha(vigente.fecha)}`,
    };
  const ultimo = ultimoConsentimiento(db, mascotaId);
  let texto = "Sin consentimiento";
  if (ultimo?.revocado) texto = "Consentimiento revocado";
  else if (ultimo?.estado === "rechazado")
    texto = `Rechazado por el tutor el ${fmtFecha(ultimo.fecha)}`;
  return { vigente: null, tipo: "error", texto };
}

// Revocar y eliminar guardan y después recargan, así que un error no prueba que no se guardara:
// se recarga una vez y se mira el resultado. Devuelve false si tampoco se puede comprobar.
async function ejecutarYComprobar(accion, estaHecho) {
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

// Botón con su propio progreso y su error al lado; no se puede pulsar dos veces.
function BotonAccion({ icono, onAccion, children }) {
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");

  async function alPulsar() {
    setOcupado(true);
    setError("");
    try {
      await onAccion();
    } catch (e) {
      setError(e.message);
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <SecondaryButton onClick={alPulsar} disabled={ocupado}>
        <Icon name={icono} size={18} />
        {ocupado ? "Un momento…" : children}
      </SecondaryButton>
      {error && <Aviso tipo="error">{error}</Aviso>}
    </div>
  );
}

function SinConfirmar({ onRecargar }) {
  const [ocupado, setOcupado] = useState(false);
  return (
    <div role="alert">
      <Aviso tipo="warning">
        <p className="mb-2">
          No se ha podido confirmar si se ha guardado. Comprueba la conexión y
          vuelve a cargar los datos.
        </p>
        <SecondaryButton
          disabled={ocupado}
          onClick={async () => {
            setOcupado(true);
            // Si vuelve a fallar, este aviso sigue aquí.
            await onRecargar().catch(() => {});
            setOcupado(false);
          }}
        >
          <Icon name="refresh" size={18} />
          Reintentar
        </SecondaryButton>
      </Aviso>
    </div>
  );
}

function PestanasMascota({ cliente, mascotas, activa, onMascota }) {
  const lista = useRef(null);

  function alPulsarTecla(e) {
    const i = mascotas.indexOf(activa);
    const destino = {
      ArrowRight: (i + 1) % mascotas.length,
      ArrowLeft: (i - 1 + mascotas.length) % mascotas.length,
      Home: 0,
      End: mascotas.length - 1,
    }[e.key];
    if (destino === undefined) return;
    e.preventDefault();
    onMascota(mascotas[destino].id);
    lista.current.children[destino].focus();
  }

  return (
    <div
      ref={lista}
      role="tablist"
      aria-label={`Mascotas de ${cliente.nombre_apellidos}`}
      onKeyDown={alPulsarTecla}
      className="flex flex-wrap gap-1 border-b border-outline-variant"
    >
      {mascotas.map((m) => (
        <button
          key={m.id}
          id={`pestana-${m.id}`}
          type="button"
          role="tab"
          aria-selected={m === activa}
          aria-controls="panel-mascota"
          tabIndex={m === activa ? 0 : -1}
          onClick={() => onMascota(m.id)}
          className={`-mb-px inline-flex min-h-11 items-center gap-2 border-b-2 px-4 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 ${
            m === activa
              ? "border-brand-600 text-brand-700"
              : "border-transparent text-on-surface-variant hover:text-brand-700"
          }`}
        >
          <Icon name="pets" size={18} />
          {m.nombre}
        </button>
      ))}
    </div>
  );
}

function ResumenMascota({ mascota }) {
  const datos = [
    ["Especie", mascota.especie],
    ["Raza", mascota.raza],
    ["Edad", mascota.edad != null && `${mascota.edad} años`],
    ["Peso", mascota.peso_aprox_kg != null && `${mascota.peso_aprox_kg} kg`],
    ["Microchip", mascota.microchip],
  ].filter(([, valor]) => valor);
  return (
    <Card title={mascota.nombre}>
      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3">
        {datos.map(([nombre, valor]) => (
          <div key={nombre} className="min-w-0">
            <dt className="text-xs text-on-surface-variant">{nombre}</dt>
            <dd className="text-sm font-semibold text-on-surface first-letter:uppercase wrap-anywhere">
              {valor}
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

function ConsentimientoMascota({
  db,
  cliente,
  mascota,
  subida,
  onSubir,
  sinConfirmar,
  onSinConfirmar,
  onRecargar,
}) {
  const [revocando, setRevocando] = useState(false);
  const fichero = useRef(null);
  const { vigente, tipo, texto } = estadoConsentimiento(db, mascota.id);

  async function revocar() {
    const confirmado = await ejecutarYComprobar(
      () => revocarConsentimiento(vigente.id),
      (datos) =>
        !datos.consentimientos.some((c) => c.id === vigente.id && !c.revocado),
    );
    setRevocando(false);
    if (!confirmado) onSinConfirmar(vigente.id);
  }

  return (
    <Card title="Consentimiento">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tipo={tipo}>{texto}</Badge>
        {vigente && (
          <>
            <Badge>
              {vigente.firma_tipo === "papel"
                ? "Firmado en papel"
                : "Firma digital"}
            </Badge>
            <Badge>
              {vigente.autoriza_fotos ? "Autoriza fotos" : "No autoriza fotos"}
            </Badge>
          </>
        )}
        {subida?.exito ? (
          <span role="status">
            <Badge tipo="ok">Subida completada</Badge>
          </span>
        ) : (
          vigente?.consent_blob_path && (
            <Badge tipo="ok">Papel digitalizado</Badge>
          )
        )}
      </div>

      {!vigente ? (
        <Link
          to={`/consentimiento?cliente=${cliente.id}&mascota=${mascota.id}`}
          className="mt-4 inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-brand-600 px-5 text-base font-semibold text-white shadow-sm transition hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 focus-visible:ring-offset-2"
        >
          <Icon name="draw" size={20} />
          Firmar consentimiento
        </Link>
      ) : (
        <>
          <div className="mt-4 flex flex-wrap items-start gap-2">
            <BotonAccion
              icono="download"
              onAccion={async () =>
                pdfConsentimiento({
                  cliente,
                  mascota,
                  consentimiento: await fetchConsentimiento(vigente.id),
                  clausulas: CLAUSULAS_CONSENTIMIENTO,
                  clausulaImagenes: CLAUSULA_IMAGENES,
                  clausulaComunicaciones: CLAUSULA_COMUNICACIONES,
                })
              }
            >
              Descargar PDF
            </BotonAccion>
            <Link
              to={`/consentimiento/${vigente.id}/editar`}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-outline-variant bg-surface-white px-5 text-base font-semibold text-brand-700 transition hover:bg-surface-ice focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
            >
              <Icon name="edit" size={18} />
              Editar
            </Link>
            <div className="flex flex-col items-start gap-2">
              <input
                ref={fichero}
                type="file"
                accept=".jpg,.jpeg,.png,.pdf"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = ""; // permite volver a elegir el mismo fichero tras un error
                  if (f) onSubir(vigente.id, f);
                }}
              />
              <SecondaryButton
                disabled={subida?.subiendo}
                onClick={() => fichero.current.click()}
              >
                <Icon name="upload" size={18} />
                {subida?.subiendo ? "Subiendo…" : "Subir en papel"}
              </SecondaryButton>
              {subida?.error && <Aviso tipo="error">{subida.error}</Aviso>}
            </div>
          </div>
          <div className="mt-4 space-y-3 border-t border-outline-variant pt-4">
            <SecondaryButton
              className={BOTON_PELIGRO}
              disabled={sinConfirmar[vigente.id]}
              onClick={() => setRevocando(true)}
            >
              <Icon name="cancel" size={18} />
              Revocar
            </SecondaryButton>
            {sinConfirmar[vigente.id] && (
              <SinConfirmar onRecargar={onRecargar} />
            )}
          </div>
        </>
      )}

      {revocando && (
        <DialogoConfirmar
          titulo={`¿Revocar el consentimiento de ${mascota.nombre}?`}
          confirmar="Revocar"
          peligro
          onConfirmar={revocar}
          onCancelar={() => setRevocando(false)}
        >
          Habrá que firmar uno nuevo antes de la próxima visita.
        </DialogoConfirmar>
      )}
    </Card>
  );
}

function Visitas({ visitas }) {
  return (
    <Card title="Visitas">
      {visitas.length === 0 ? (
        <p className="text-sm text-on-surface-variant">
          Todavía no hay visitas.
        </p>
      ) : (
        <ul className="divide-y divide-outline-variant">
          {visitas.map((v) => (
            <li
              key={v.id}
              className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm first:pt-0 last:pb-0"
            >
              <span>
                <span className="font-semibold text-on-surface">
                  {fmtFecha(v.fecha)}
                </span>{" "}
                <span className="text-on-surface-variant">
                  · {(v.servicios || []).join(", ") || "Sin servicios"}
                </span>
              </span>
              <Badge tipo={v.estado === "entregada" ? "ok" : "warning"}>
                {v.estado === "entregada" ? "Entregada" : "Ingresada"}
              </Badge>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

// `historial`: undefined (oculto) o { estado: "cargando" | "error" | "listo", datos }.
function Historial({ historial, onVer, onOcultar }) {
  return (
    <Card title="Historial de tratamientos">
      <SecondaryButton
        aria-expanded={!!historial}
        onClick={historial ? onOcultar : onVer}
      >
        <Icon name="schedule" size={18} />
        {historial ? "Ocultar historial" : "Ver historial"}
      </SecondaryButton>
      {historial?.estado === "cargando" && (
        <Estado tipo="cargando" mensaje="Cargando historial…" />
      )}
      {historial?.estado === "error" && (
        <Estado
          tipo="error"
          mensaje="No se ha podido cargar el historial."
          onReintentar={onVer}
        />
      )}
      {historial?.estado === "listo" &&
        (historial.datos.length === 0 ? (
          <p className="mt-4 text-sm text-on-surface-variant">
            Sin tratamientos registrados.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-outline-variant">
            {historial.datos.map((t) => (
              <li key={t.id} className="py-3 text-sm first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-on-surface">
                    {fmtFecha(t.fecha)}
                  </span>
                  <span className="text-on-surface">{t.tipo_servicio}</span>
                  {t.personal && (
                    <span className="text-on-surface-variant">
                      · {t.personal}
                    </span>
                  )}
                  <Badge tipo={t.fuente === "ingreso" ? "info" : "warning"}>
                    {t.fuente}
                  </Badge>
                </div>
                {t.notas && (
                  <p className="mt-1 text-on-surface-variant">{t.notas}</p>
                )}
              </li>
            ))}
          </ul>
        ))}
    </Card>
  );
}

function DatosPrivacidad({
  cliente,
  sinConfirmar,
  onSinConfirmar,
  onRecargar,
  onEliminado,
}) {
  const [eliminando, setEliminando] = useState(false);

  async function eliminar() {
    const confirmado = await ejecutarYComprobar(
      () => eliminarCliente(cliente.id),
      (datos) => !datos.clientes.some((c) => c.id === cliente.id),
    );
    setEliminando(false);
    if (confirmado) onEliminado(cliente);
    else onSinConfirmar(cliente.id);
  }

  return (
    <Card
      title="Datos y privacidad"
      subtitle="Derechos del tutor sobre sus datos (RGPD): portabilidad y supresión."
      className="mt-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <BotonAccion
          icono="download"
          onAccion={async () =>
            descargarJSON(
              await exportarCliente(cliente.id),
              `datos_${cliente.dni_nie}.json`,
            )
          }
        >
          Exportar datos
        </BotonAccion>
        <SecondaryButton
          className={BOTON_PELIGRO}
          disabled={sinConfirmar[cliente.id]}
          onClick={() => setEliminando(true)}
        >
          <Icon name="cancel" size={18} />
          Eliminar cliente
        </SecondaryButton>
      </div>
      {sinConfirmar[cliente.id] && (
        <div className="mt-3">
          <SinConfirmar onRecargar={onRecargar} />
        </div>
      )}
      {eliminando && (
        <DialogoConfirmar
          titulo={`¿Eliminar a ${cliente.nombre_apellidos}?`}
          confirmar="Eliminar todo"
          peligro
          onConfirmar={eliminar}
          onCancelar={() => setEliminando(false)}
        >
          Se eliminarán todos sus datos, sus mascotas, sus consentimientos y sus
          visitas. No se pueden recuperar.
        </DialogoConfirmar>
      )}
    </Card>
  );
}

// Los historiales, las subidas y los resultados sin confirmar los guarda la página por id: así
// una respuesta tardía nunca aparece en otra mascota.
export default function FichaCliente({
  db,
  cliente,
  mascotaId,
  onMascota,
  refTitulo,
  historiales,
  onVerHistorial,
  onOcultarHistorial,
  subidas,
  onSubir,
  sinConfirmar,
  onSinConfirmar,
  onRecargar,
  onEliminado,
}) {
  const mascotas = db.mascotas.filter((m) => m.cliente_id === cliente.id);
  const activa = mascotas.find((m) => m.id === mascotaId) ?? mascotas[0];
  const vigente = activa && consentimientoVigente(db, activa.id);
  const conPestanas = mascotas.length > 1;

  return (
    <article aria-labelledby="titulo-ficha" className="space-y-4">
      <header>
        <h2
          id="titulo-ficha"
          ref={refTitulo}
          tabIndex={-1}
          className="scroll-mt-20 font-display text-2xl font-bold text-on-surface outline-none wrap-anywhere"
        >
          {cliente.nombre_apellidos}
        </h2>
        <div className="flex flex-wrap items-center gap-x-5 text-sm text-on-surface-variant">
          <span>{cliente.dni_nie}</span>
          <a
            href={`tel:${cliente.telefono.replace(/[^+\d]/g, "")}`}
            className={ENLACE}
          >
            {cliente.telefono}
          </a>
          {cliente.email && (
            <a
              href={`mailto:${cliente.email}`}
              className={`${ENLACE} wrap-anywhere`}
            >
              {cliente.email}
            </a>
          )}
        </div>
      </header>

      {conPestanas && (
        <PestanasMascota
          cliente={cliente}
          mascotas={mascotas}
          activa={activa}
          onMascota={onMascota}
        />
      )}

      {activa ? (
        <div
          key={activa.id}
          className="space-y-4"
          {...(conPestanas && {
            id: "panel-mascota",
            role: "tabpanel",
            "aria-labelledby": `pestana-${activa.id}`,
          })}
        >
          <ResumenMascota mascota={activa} />
          <ConsentimientoMascota
            db={db}
            cliente={cliente}
            mascota={activa}
            subida={vigente && subidas[vigente.id]}
            onSubir={onSubir}
            sinConfirmar={sinConfirmar}
            onSinConfirmar={onSinConfirmar}
            onRecargar={onRecargar}
          />
          <Visitas
            visitas={db.visitas
              .filter((v) => v.mascota_id === activa.id)
              .sort((a, b) => (a.fecha < b.fecha ? 1 : -1))}
          />
          <Historial
            historial={historiales[activa.id]}
            onVer={() => onVerHistorial(activa.id)}
            onOcultar={() => onOcultarHistorial(activa.id)}
          />
        </div>
      ) : (
        <Aviso tipo="info">Este cliente no tiene mascotas registradas.</Aviso>
      )}

      <DatosPrivacidad
        cliente={cliente}
        sinConfirmar={sinConfirmar}
        onSinConfirmar={onSinConfirmar}
        onRecargar={onRecargar}
        onEliminado={onEliminado}
      />
    </article>
  );
}
