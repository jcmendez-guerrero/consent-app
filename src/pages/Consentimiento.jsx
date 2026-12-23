import { useEffect, useState } from "react";
import { useDirty } from "../contexts/DirtyContext";
import {
  Link,
  useNavigate,
  useSearchParams,
  useLocation,
} from "react-router-dom";
import {
  useDB,
  useDBStatus,
  upsertCliente,
  upsertMascota,
  guardarConsentimiento,
  consumirSesionFirma,
  consentimientoVigente,
  refetch,
} from "../lib/store";
import {
  CLAUSULAS_CONSENTIMIENTO,
  CLAUSULA_IMAGENES,
  CLAUSULA_COMUNICACIONES,
  CONDICIONES_PREEXISTENTES_OPCIONES,
  LEGAL_VERSION,
  textoLegalCompleto,
  hashTexto,
  hashesConsentimiento,
  RESUMEN_TERMINOS,
  RESUMEN_RGPD,
  RESUMEN_IMAGENES,
  clausulasTerminos,
} from "../lib/legal";
import { pdfConsentimiento } from "../lib/pdf";
import { usePaginaAbierta } from "../lib/paginaAbierta";
import {
  Card,
  Field,
  TextInput,
  PrimaryButton,
  Chip,
  Aviso,
  Estado,
  Badge,
  ActionBar,
  inputCls,
} from "../components/ui";
import Icon from "../components/Icon";
import BloqueAceptacion from "../components/BloqueAceptacion";
import DispositivoFirma from "../components/DispositivoFirma";

const CLIENTE_VACIO = {
  nombre_apellidos: "",
  dni_nie: "",
  telefono: "",
  email: "",
};
const MASCOTA_VACIA = {
  nombre: "",
  especie: "perro",
  raza: "",
  edad: "",
  peso_aprox_kg: "",
  microchip: "",
  observaciones_generales: "",
};
const ESPECIES = ["perro", "gato", "conejo", "hámster", "cobaya", "otro"];

export default function Consentimiento() {
  const db = useDB();
  const { isLoading: cargandoDB, loadError: errorDB } = useDBStatus();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const clienteIdParam = params.get("cliente");
  const mascotaIdParam = params.get("mascota");
  const { setDirty } = useDirty();
  const abierta = usePaginaAbierta();

  // Al volver desde la confirmación para corregir datos, se reenvía el borrador.
  const borrador = useLocation().state;
  const hayBorrador = !!borrador?.cliente;

  // El borrador no está guardado en ningún sitio.
  useEffect(() => {
    if (hayBorrador) setDirty(true);
  }, [hayBorrador, setDirty]);

  const [cliente, setCliente] = useState(
    borrador?.cliente ? { ...borrador.cliente } : { ...CLIENTE_VACIO },
  );
  const [mascota, setMascota] = useState(
    borrador?.mascota ? { ...borrador.mascota } : { ...MASCOTA_VACIA },
  );
  const [condicionesPreexistentes, setCondicionesPreexistentes] = useState(
    borrador?.condicionesPreexistentes ?? [],
  );
  const [condicionesOtras, setCondicionesOtras] = useState(
    borrador?.condicionesOtras ?? "",
  );
  const [generando, setGenerando] = useState(false);
  const [mostrarModalFirma, setMostrarModalFirma] = useState(false);
  const [error, setError] = useState("");

  // db se carga de forma asíncrona: si el cliente/mascota referenciados en la URL
  // todavía no estaban disponibles al montar, se rellenan en cuanto llegan
  // (ajuste de estado durante el render, sin efecto intermedio).
  if (clienteIdParam && cliente.id !== clienteIdParam) {
    const c = db.clientes.find((x) => x.id === clienteIdParam);
    if (c) setCliente({ ...c });
  }
  if (mascotaIdParam && mascota.id !== mascotaIdParam) {
    const m = db.mascotas.find((x) => x.id === mascotaIdParam);
    if (m) setMascota({ ...m });
  }

  const setC = (k) => (e) => {
    setDirty(true);
    setCliente({ ...cliente, [k]: e.target.value });
  };
  const setM = (k) => (e) => {
    setDirty(true);
    setMascota({ ...mascota, [k]: e.target.value });
  };

  function handleDniBlur() {
    if (!cliente.dni_nie.trim() || cliente.id) return;
    const encontrado = db.clientes.find(
      (c) =>
        c.dni_nie.trim().toUpperCase() === cliente.dni_nie.trim().toUpperCase(),
    );
    if (encontrado) {
      setDirty(true);
      setCliente({ ...encontrado });
    }
  }

  const tieneConsentimientoPrevio =
    !!cliente.id && db.consentimientos.some((c) => c.cliente_id === cliente.id);
  const clausulasVisibles = tieneConsentimientoPrevio
    ? CLAUSULAS_CONSENTIMIENTO.filter((c) => c.id !== "rgpd")
    : CLAUSULAS_CONSENTIMIENTO;

  const mascotasExistentes = cliente.id
    ? db.mascotas.filter((m) => m.cliente_id === cliente.id)
    : [];

  // Feature 008: sin consentimiento vigente para la mascota se ofrece firmar consentimiento
  // e ingreso de una vez. La protección de datos solo se omite si el cliente ya tiene una aceptada.
  const consentimientoMascota = mascota.id
    ? consentimientoVigente(db, mascota.id)
    : null;
  const mostrarCombinado = !consentimientoMascota;
  const clienteConRgpdVigente =
    !!cliente.id &&
    db.consentimientos.some(
      (c) =>
        c.cliente_id === cliente.id && c.estado === "aceptado" && !c.revocado,
    );

  // Nada se guarda en el servidor: el borrador viaja en el estado del router y se registra
  // todo junto cuando el tutor firma (o se confirma el papel) en la pantalla de ingreso.
  function irAIngresoCombinado() {
    if (!datosOk) return;
    setDirty(false);
    navigate("/ingreso", {
      state: {
        consentimientoPendiente: {
          cliente,
          mascota,
          mascotaId: mascota.id || null,
          condicionesPreexistentes,
          condicionesOtras,
          excluyeRgpd: clienteConRgpdVigente,
        },
      },
    });
  }

  function seleccionarMascota(m) {
    setDirty(true);
    setMascota({ ...m });
  }

  function toggleCondicion(c) {
    setDirty(true);
    setCondicionesPreexistentes((prev) =>
      prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c],
    );
  }

  const datosOk =
    cliente.nombre_apellidos.trim() &&
    cliente.dni_nie.trim() &&
    cliente.telefono.trim() &&
    cliente.email.trim() &&
    mascota.nombre.trim();

  // El documento se genera en blanco a propósito: el tutor debe poder leer cada
  // cláusula y decidir por sí mismo antes de que nadie marque nada por él. Las
  // respuestas reales (lo que el tutor marcó a mano en el papel firmado) se
  // registran después, en la pantalla de confirmación.
  async function generarEImprimir() {
    if (generando || !datosOk) return;
    setGenerando(true);
    setError("");
    try {
      const textoAceptado = textoLegalCompleto([
        ...clausulasVisibles,
        CLAUSULA_IMAGENES,
        CLAUSULA_COMUNICACIONES,
      ]);
      const consentimientoPreview = {
        fecha: new Date().toISOString(),
        firma_tipo: "papel",
        firma: null,
        clausulas_respuestas: {},
        estado: "aceptado",
        condiciones_preexistentes: condicionesPreexistentes,
        condiciones_preexistentes_otras: condicionesOtras,
        autoriza_fotos: false,
        autoriza_comunicaciones: false,
        legal_version: LEGAL_VERSION,
        legal_hash: await hashTexto(textoAceptado),
      };
      await pdfConsentimiento({
        cliente,
        mascota,
        consentimiento: consentimientoPreview,
        clausulas: clausulasVisibles,
        clausulaImagenes: CLAUSULA_IMAGENES,
        clausulaComunicaciones: CLAUSULA_COMUNICACIONES,
      });
      if (!abierta.current) return;
      setDirty(false);
      navigate("/consentimiento/confirmar", {
        state: {
          cliente,
          mascota,
          condicionesPreexistentes,
          condicionesOtras,
          excluyeRgpd: tieneConsentimientoPrevio,
        },
      });
    } catch (e) {
      console.error(e);
      setError("No se pudo generar el consentimiento: " + (e.message || e));
    } finally {
      setGenerando(false);
    }
  }

  async function handleFirmaDigitalCompletada(resultado, sesionId) {
    if (!datosOk) return;
    setError("");
    try {
      // 1. Verificación de versiones y hashes
      const localHashes = await hashesConsentimiento({
        excluyeRgpd: tieneConsentimientoPrevio,
      });

      if (
        resultado.legal_version !== LEGAL_VERSION ||
        resultado.legal_hashes?.terminos !== localHashes.terminos ||
        (!tieneConsentimientoPrevio &&
          resultado.legal_hashes?.rgpd !== localHashes.rgpd)
      ) {
        setError(
          "La tablet tiene una versión desactualizada del texto legal. Por favor, actualiza la página en la tablet e inténtalo de nuevo.",
        );
        setMostrarModalFirma(false);
        return;
      }

      if (
        !tieneConsentimientoPrevio &&
        resultado.decisiones?.rgpd === "rechaza"
      ) {
        setError(
          "El tutor debe aceptar el tratamiento de datos personales (RGPD) para poder registrar el consentimiento.",
        );
        setMostrarModalFirma(false);
        return;
      }

      // 2. Persistir cliente y mascota
      const clienteId = await upsertCliente(cliente);
      const mascotaId = await upsertMascota({
        ...mascota,
        cliente_id: clienteId,
      });

      // 3. Respuestas y estado
      const decisionTerminos = resultado.decisiones?.terminos || "acepta";
      const terminosRechazados = decisionTerminos === "rechaza";
      const estado = terminosRechazados ? "rechazado" : "aceptado";

      const respuestas = {
        servicios: decisionTerminos,
        veracidad: decisionTerminos,
        exoneracion: decisionTerminos,
        emergencias: decisionTerminos,
        vigencia: decisionTerminos,
      };
      if (!tieneConsentimientoPrevio) {
        respuestas.rgpd = resultado.decisiones?.rgpd || "acepta";
      }

      const textoAceptado = textoLegalCompleto([
        ...clausulasVisibles,
        CLAUSULA_IMAGENES,
        CLAUSULA_COMUNICACIONES,
      ]);

      const consentimiento = {
        cliente_id: clienteId,
        mascota_id: mascotaId,
        fecha: new Date().toISOString(),
        firma_tipo: "digital",
        firma: resultado.firma_tutor,
        firma_tienda: resultado.firma_tienda,
        clausulas_respuestas: respuestas,
        estado,
        condiciones_preexistentes: condicionesPreexistentes,
        condiciones_preexistentes_otras: condicionesOtras,
        autoriza_fotos: !!resultado.decisiones?.fotos,
        autoriza_comunicaciones: !!resultado.decisiones?.comunicaciones,
        legal_version: LEGAL_VERSION,
        legal_hash: await hashTexto(textoAceptado),
        formato_aceptacion: "bloques",
        legal_hashes: resultado.legal_hashes,
        firma_sesion_id: sesionId,
      };

      const result = await guardarConsentimiento(consentimiento);
      await consumirSesionFirma(sesionId);

      await pdfConsentimiento({
        cliente: { ...cliente, id: clienteId },
        mascota: { ...mascota, id: mascotaId, cliente_id: clienteId },
        consentimiento: { ...consentimiento, id: result.id },
        clausulas: clausulasVisibles,
        clausulaImagenes: CLAUSULA_IMAGENES,
        clausulaComunicaciones: CLAUSULA_COMUNICACIONES,
      });

      if (!abierta.current) return;
      setDirty(false);
      setMostrarModalFirma(false);
      if (estado === "aceptado") {
        navigate(`/ingreso?mascota=${mascotaId}`);
      } else {
        navigate("/clientes");
      }
    } catch (e) {
      console.error(e);
      setError("Error al registrar la firma digital: " + (e.message || e));
      setMostrarModalFirma(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <Badge>Paso 1</Badge>
        <h1 className="font-display text-2xl font-bold text-on-surface">
          Consentimiento informado y exoneración de responsabilidad
        </h1>
        <p className="text-sm text-on-surface-variant">
          Se firma una vez por mascota, en papel. Vigencia indefinida hasta
          revocación expresa por escrito.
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

      <Card title="1 · Datos del tutor">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nombre y apellidos" required>
            <TextInput
              value={cliente.nombre_apellidos}
              onChange={setC("nombre_apellidos")}
              autoComplete="off"
            />
          </Field>
          <Field label="DNI / NIE" required>
            <TextInput
              value={cliente.dni_nie}
              onChange={setC("dni_nie")}
              onBlur={handleDniBlur}
              autoComplete="off"
            />
          </Field>
          {tieneConsentimientoPrevio && (
            <div className="sm:col-span-2">
              <Aviso tipo="info">
                Cliente ya registrado. El consentimiento de protección de datos
                ya está en vigor; solo se recogerán las cláusulas del servicio
                para la nueva mascota.
              </Aviso>
            </div>
          )}
          <Field label="Teléfono de contacto" required>
            <TextInput
              type="tel"
              value={cliente.telefono}
              onChange={setC("telefono")}
              autoComplete="off"
            />
          </Field>
          <Field label="Correo electrónico" required>
            <TextInput
              type="email"
              value={cliente.email}
              onChange={setC("email")}
              autoComplete="off"
            />
          </Field>
        </div>
      </Card>

      <Card title="2 · Datos de la mascota">
        {mascotasExistentes.length > 0 && (
          <div className="mb-4">
            <p className="mb-2 text-sm font-semibold text-brand-700">
              Mascotas registradas — selecciona o rellena una nueva:
            </p>
            <div className="flex flex-wrap gap-2">
              {mascotasExistentes.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => seleccionarMascota(m)}
                  className={`rounded-full border px-4 py-1.5 text-sm font-semibold transition ${
                    mascota.id === m.id
                      ? "border-brand-600 bg-brand-600 text-white"
                      : "border-brand-300 text-brand-700 hover:bg-brand-100"
                  }`}
                >
                  {m.nombre} · {m.especie}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setDirty(true);
                  setMascota({ ...MASCOTA_VACIA });
                }}
                className="min-h-11 rounded-full border border-dashed border-brand-300 px-4 py-1.5 text-sm font-semibold text-on-surface-variant hover:bg-brand-50"
              >
                + Nueva mascota
              </button>
            </div>
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nombre" required>
            <TextInput value={mascota.nombre} onChange={setM("nombre")} />
          </Field>
          <Field label="Especie">
            <select
              value={mascota.especie || "perro"}
              onChange={setM("especie")}
              className={inputCls}
            >
              {ESPECIES.map((e) => (
                <option key={e} value={e}>
                  {e.charAt(0).toUpperCase() + e.slice(1)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Raza">
            <TextInput value={mascota.raza} onChange={setM("raza")} />
          </Field>
          <Field label="Edad (años)">
            <TextInput
              type="number"
              min="0"
              value={mascota.edad}
              onChange={setM("edad")}
            />
          </Field>
          <Field label="Peso aproximado (kg)">
            <TextInput
              type="number"
              min="0"
              step="0.1"
              value={mascota.peso_aprox_kg}
              onChange={setM("peso_aprox_kg")}
            />
          </Field>
          <Field label="Número de microchip">
            <TextInput value={mascota.microchip} onChange={setM("microchip")} />
          </Field>
          <Field label="Observaciones (carácter, patologías, alergias…)">
            <TextInput
              value={mascota.observaciones_generales}
              onChange={setM("observaciones_generales")}
            />
          </Field>
        </div>
      </Card>

      <Card
        title="3 · Declaraciones y aceptación de condiciones"
        subtitle="El documento se genera en blanco para que el tutor lea cada cláusula y marque él mismo si acepta o no, a mano."
      >
        <div className="mb-4 rounded-xl border border-outline-variant bg-brand-50 p-4">
          <h3 className="mb-2 font-semibold text-brand-700">
            Condiciones preexistentes conocidas de la mascota
          </h3>
          <div className="flex flex-wrap gap-2">
            {CONDICIONES_PREEXISTENTES_OPCIONES.map((c) => (
              <Chip
                key={c}
                active={condicionesPreexistentes.includes(c)}
                onClick={() => toggleCondicion(c)}
              >
                {c}
              </Chip>
            ))}
          </div>
          <div className="mt-3">
            <TextInput
              value={condicionesOtras}
              onChange={(e) => {
                setDirty(true);
                setCondicionesOtras(e.target.value);
              }}
              placeholder="Otras condiciones o detalles (opcional)"
            />
          </div>
        </div>

        <ActionBar>
          {error && (
            <div className="mb-4">
              <Aviso tipo="error">{error}</Aviso>
            </div>
          )}
          {consentimientoMascota && (
            <div className="mb-4">
              <Aviso tipo="info">
                Esta mascota ya tiene un consentimiento vigente. Para registrar
                el ingreso usa la{" "}
                <Link
                  to={`/ingreso?mascota=${mascota.id}`}
                  className="font-bold underline"
                >
                  ficha de ingreso
                </Link>
                .
              </Aviso>
            </div>
          )}
          <div className="mb-4 flex flex-wrap items-center gap-3">
            {mostrarCombinado && (
              <PrimaryButton
                onClick={irAIngresoCombinado}
                disabled={!datosOk || generando}
              >
                ⚡ Consentimiento + ingreso (una firma)
              </PrimaryButton>
            )}
            {mostrarCombinado ? (
              <button
                type="button"
                onClick={() => setMostrarModalFirma(true)}
                disabled={!datosOk || generando}
                className="min-h-11 rounded-lg border border-brand-300 bg-surface-white px-5 py-3 text-base font-semibold text-brand-700 transition hover:bg-brand-50 disabled:opacity-50"
              >
                📱 Solo consentimiento: firmar en dispositivo
              </button>
            ) : (
              <PrimaryButton
                onClick={() => setMostrarModalFirma(true)}
                disabled={!datosOk || generando}
              >
                📱 Firmar en dispositivo de la tienda
              </PrimaryButton>
            )}
            <button
              type="button"
              onClick={generarEImprimir}
              disabled={!datosOk || generando}
              className="min-h-11 rounded-lg border border-brand-300 bg-surface-white px-5 py-3 text-base font-semibold text-brand-700 transition hover:bg-brand-50 disabled:opacity-50"
            >
              {generando
                ? "Generando…"
                : mostrarCombinado
                  ? "Solo consentimiento: imprimir en papel"
                  : "Generar e imprimir consentimiento en papel"}
            </button>
            {!datosOk && (
              <span className="inline-flex items-center gap-1 text-sm font-semibold text-on-surface">
                <Icon name="warning" size={18} className="text-warning" />
                Faltan datos obligatorios del tutor o la mascota.
              </span>
            )}
          </div>
        </ActionBar>

        <div className="space-y-4">
          <div>
            <h3 className="mb-1.5 text-xs font-bold uppercase tracking-wider text-brand-600">
              A · Condiciones de prestación del servicio
            </h3>
            <BloqueAceptacion
              titulo="1. Términos y condiciones del servicio (Cláusulas 1 a 5)"
              resumen={RESUMEN_TERMINOS}
              clausulas={clausulasTerminos()}
              readOnly={true}
            />
          </div>

          <div>
            <h3 className="mb-1.5 text-xs font-bold uppercase tracking-wider text-brand-600">
              B · Protección de datos personales (RGPD) y comunicaciones
            </h3>
            <div className="space-y-3">
              {!tieneConsentimientoPrevio && (
                <BloqueAceptacion
                  titulo="2. Protección de datos (RGPD / LOPDGDD)"
                  resumen={RESUMEN_RGPD}
                  clausulas={[
                    CLAUSULAS_CONSENTIMIENTO.find((c) => c.id === "rgpd"),
                  ]}
                  readOnly={true}
                />
              )}

              <BloqueAceptacion
                titulo="3. Comunicaciones comerciales y recordatorios (opcional)"
                resumen="Consentimiento opcional para recibir comunicaciones por WhatsApp, email o SMS."
                clausulas={[CLAUSULA_COMUNICACIONES]}
                readOnly={true}
                opcional={true}
              />
            </div>
          </div>

          <div>
            <h3 className="mb-1.5 text-xs font-bold uppercase tracking-wider text-brand-600">
              C · Fotografías y redes sociales (opcional)
            </h3>
            <BloqueAceptacion
              titulo="4. Fotografías y redes sociales (opcional)"
              resumen={RESUMEN_IMAGENES}
              clausulas={[CLAUSULA_IMAGENES]}
              readOnly={true}
              opcional={true}
            />
          </div>
        </div>
      </Card>

      {mostrarModalFirma && (
        <DispositivoFirma
          tipo="consentimiento"
          payload={{
            cliente,
            mascota,
            condicionesPreexistentes,
            condicionesOtras,
            excluyeRgpd: tieneConsentimientoPrevio,
          }}
          onFirmada={handleFirmaDigitalCompletada}
          onUsarPapel={() => {
            setMostrarModalFirma(false);
            generarEImprimir();
          }}
          onCerrar={() => setMostrarModalFirma(false)}
        />
      )}
    </div>
  );
}
