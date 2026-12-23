import { useEffect, useMemo, useRef, useState } from "react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import {
  useDB,
  useDBStatus,
  getDB,
  fetchTratamientos,
  uploadConsentBlob,
  refetch,
} from "../lib/store";
import { filtrarClientes } from "../lib/buscar";
import {
  Aviso,
  Badge,
  Chip,
  Estado,
  Field,
  SecondaryButton,
  TextInput,
} from "../components/ui";
import FichaCliente, { estadoConsentimiento } from "../components/FichaCliente";
import Icon from "../components/Icon";

function EntradaCliente({
  cliente,
  mascotas,
  faltaConsentimiento,
  abierta,
  onAbrir,
}) {
  return (
    <li>
      <Link
        id={`cliente-${cliente.id}`}
        to={`/clientes/${cliente.id}`}
        aria-current={abierta ? "true" : undefined}
        onClick={onAbrir}
        className={`block min-h-11 rounded-lg border px-4 py-3 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-300 ${
          abierta
            ? "border-brand-600 bg-info-subtle"
            : "border-outline-variant/40 bg-surface-white hover:bg-brand-50"
        }`}
      >
        <span className="flex items-start justify-between gap-2">
          <span className="min-w-0 font-semibold text-on-surface wrap-anywhere">
            {cliente.nombre_apellidos}
          </span>
          <span className="shrink-0 text-sm text-on-surface-variant">
            {cliente.telefono || cliente.dni_nie}
          </span>
        </span>
        <span className="mt-1 flex flex-wrap items-center justify-between gap-2 text-sm text-on-surface-variant">
          <span className="flex min-w-0 items-center gap-1.5">
            <Icon name="pets" size={16} />
            {mascotas.map((m) => m.nombre).join(", ") || "Sin mascotas"}
          </span>
          {faltaConsentimiento && (
            <Badge tipo="warning">Falta consentimiento</Badge>
          )}
        </span>
      </Link>
    </li>
  );
}

export default function Clientes() {
  const db = useDB();
  const { isLoading, loadError } = useDBStatus();
  const { clienteId } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const [filtro, setFiltro] = useState("");
  const [soloSin, setSoloSin] = useState(false);
  const [historiales, setHistoriales] = useState({}); // mascota_id → { estado, datos }
  const [subidas, setSubidas] = useState({}); // consentimiento_id → { subiendo, error, exito }
  const [sinConfirmar, setSinConfirmar] = useState({}); // id de consentimiento o cliente → true
  const [eliminado, setEliminado] = useState("");
  const tituloFicha = useRef(null);
  const avisoEliminado = useRef(null);
  const scrollLista = useRef(0);
  const clienteAnterior = useRef(undefined);

  const entradas = useMemo(
    () =>
      [...db.clientes]
        .sort((a, b) =>
          a.nombre_apellidos.localeCompare(b.nombre_apellidos, "es"),
        )
        .map((cliente) => {
          const mascotas = db.mascotas.filter(
            (m) => m.cliente_id === cliente.id,
          );
          return {
            cliente,
            mascotas,
            faltaConsentimiento: mascotas.some(
              (m) => !estadoConsentimiento(db, m.id).vigente,
            ),
          };
        }),
    [db],
  );
  const visibles = useMemo(() => {
    const encontrados = new Set(filtrarClientes(db, filtro));
    return entradas.filter(
      (e) => encontrados.has(e.cliente) && (!soloSin || e.faltaConsentimiento),
    );
  }, [db, entradas, filtro, soloSin]);

  const cliente = db.clientes.find((c) => c.id === clienteId);
  // Al abrir otro cliente, también desde la búsqueda, el aviso ya no procede.
  if (eliminado && cliente) setEliminado("");

  // Por debajo de 1024 px se ve la lista o la ficha: el foco acompaña al cambio y la lista
  // recupera su posición, que ScrollToTop pone a cero en cada cambio de ruta.
  useEffect(() => {
    const anterior = clienteAnterior.current;
    clienteAnterior.current = clienteId;
    if (window.matchMedia("(min-width: 64rem)").matches) return;
    if (clienteId) {
      tituloFicha.current?.focus({ preventScroll: true });
    } else if (anterior) {
      window.scrollTo(0, scrollLista.current);
      document.getElementById(`cliente-${anterior}`)?.focus();
    }
  }, [clienteId]);

  // La ruta cambia un render después que el aviso, que solo se pinta sin cliente abierto.
  useEffect(() => {
    if (eliminado && !clienteId) avisoEliminado.current?.focus();
  }, [eliminado, clienteId]);

  async function verHistorial(mascotaId) {
    const guardar = (valor) =>
      // Si se ocultó mientras cargaba, no se vuelve a abrir.
      setHistoriales((prev) =>
        prev[mascotaId] ? { ...prev, [mascotaId]: valor } : prev,
      );
    setHistoriales((prev) => ({
      ...prev,
      [mascotaId]: { estado: "cargando" },
    }));
    try {
      guardar({ estado: "listo", datos: await fetchTratamientos(mascotaId) });
    } catch {
      guardar({ estado: "error" });
    }
  }

  function ocultarHistorial(mascotaId) {
    setHistoriales((prev) => ({ ...prev, [mascotaId]: undefined }));
  }

  async function subir(consentimientoId, fichero) {
    const guardar = (valor) =>
      setSubidas((prev) => ({ ...prev, [consentimientoId]: valor }));
    guardar({ subiendo: true });
    try {
      await uploadConsentBlob(consentimientoId, fichero);
      guardar({ exito: true });
    } catch (e) {
      guardar({ error: e.message });
    }
  }

  function alEliminar({ nombre_apellidos }) {
    setEliminado(nombre_apellidos);
    navigate("/clientes", { replace: true });
  }

  // Una recarga correcta resuelve los resultados pendientes de confirmar.
  async function recargar() {
    await refetch();
    setSinConfirmar({});
    if (
      cliente &&
      sinConfirmar[cliente.id] &&
      !getDB().clientes.some((c) => c.id === cliente.id)
    )
      alEliminar(cliente);
  }

  const aviso = loadError && (
    <Estado
      tipo="error"
      mensaje={`Error al conectar con la base de datos: ${loadError}. Comprueba tu conexión.`}
      onReintentar={recargar}
    />
  );

  if (!db.clientes.length && (isLoading || loadError))
    return (
      aviso || (
        <Estado
          tipo="cargando"
          mensaje="Cargando datos… Por favor, espera un momento."
        />
      )
    );

  const hayFiltros = filtro !== "" || soloSin;

  return (
    <div className="space-y-4">
      {aviso}
      {eliminado && !clienteId && (
        <div
          ref={avisoEliminado}
          tabIndex={-1}
          role="status"
          className="rounded-lg outline-none"
        >
          <Aviso tipo="ok">
            Se han eliminado todos los datos de {eliminado}.
          </Aviso>
        </div>
      )}

      <div className="gap-6 lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start">
        <section
          aria-labelledby="titulo-clientes"
          className={`flex-col gap-3 lg:sticky lg:top-20 lg:flex lg:h-[calc(100dvh-6.5rem)] ${
            cliente ? "hidden" : "flex"
          }`}
        >
          {clienteId && !cliente && (
            <div className="lg:hidden">
              <Aviso tipo="warning">No se ha encontrado este cliente.</Aviso>
            </div>
          )}
          <h1
            id="titulo-clientes"
            className="flex flex-wrap items-center gap-3 font-display text-2xl font-bold text-on-surface"
          >
            Clientes
            <Badge>{db.clientes.length} en total</Badge>
          </h1>

          {db.clientes.length === 0 ? (
            <Aviso tipo="info">
              Todavía no hay clientes. El alta se hace firmando el{" "}
              <Link to="/consentimiento" className="font-bold underline">
                consentimiento informado
              </Link>
              .
            </Aviso>
          ) : (
            <>
              <Field label="Filtrar clientes">
                <TextInput
                  type="search"
                  autoComplete="off"
                  placeholder="Nombre, DNI/NIE, teléfono, mascota…"
                  value={filtro}
                  onChange={(e) => setFiltro(e.target.value)}
                />
              </Field>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Chip
                  active={soloSin}
                  aria-pressed={soloSin}
                  onClick={() => setSoloSin(!soloSin)}
                >
                  Sin consentimiento
                </Chip>
                <p role="status" className="text-sm text-on-surface-variant">
                  {visibles.length === 1
                    ? "1 cliente"
                    : `${visibles.length} clientes`}
                </p>
              </div>
              {visibles.length === 0 ? (
                <div className="flex flex-col items-center gap-3 py-8 text-center">
                  <p className="text-sm text-on-surface-variant">
                    Ningún cliente coincide con los filtros.
                  </p>
                  {hayFiltros && (
                    <SecondaryButton
                      onClick={() => {
                        setFiltro("");
                        setSoloSin(false);
                      }}
                    >
                      Quitar filtros
                    </SecondaryButton>
                  )}
                </div>
              ) : (
                <ul className="space-y-2 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:pr-1">
                  {visibles.map((e) => (
                    <EntradaCliente
                      key={e.cliente.id}
                      {...e}
                      abierta={e.cliente.id === clienteId}
                      onAbrir={() => {
                        scrollLista.current = window.scrollY;
                      }}
                    />
                  ))}
                </ul>
              )}
            </>
          )}
        </section>

        <div className={cliente ? "" : "hidden lg:block"}>
          {cliente ? (
            <>
              <Link
                to="/clientes"
                className="mb-2 inline-flex min-h-11 items-center gap-2 rounded-lg pr-3 text-sm font-semibold text-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 lg:hidden"
              >
                <Icon name="arrow_back" size={20} />
                Volver a la lista
              </Link>
              <FichaCliente
                key={cliente.id}
                db={db}
                cliente={cliente}
                mascotaId={params.get("mascota")}
                onMascota={(id) =>
                  setParams({ mascota: id }, { replace: true })
                }
                refTitulo={tituloFicha}
                historiales={historiales}
                onVerHistorial={verHistorial}
                onOcultarHistorial={ocultarHistorial}
                subidas={subidas}
                onSubir={subir}
                sinConfirmar={sinConfirmar}
                onSinConfirmar={(id) =>
                  setSinConfirmar((prev) => ({ ...prev, [id]: true }))
                }
                onRecargar={recargar}
                onEliminado={alEliminar}
              />
            </>
          ) : (
            db.clientes.length > 0 && (
              <div className="rounded-xl border border-dashed border-outline-variant px-6 py-16 text-center">
                <Icon
                  name={clienteId ? "warning" : "person"}
                  size={32}
                  className="mx-auto mb-3 text-outline"
                />
                <p className="font-display text-lg font-semibold text-on-surface">
                  {clienteId
                    ? "No se ha encontrado este cliente"
                    : "Selecciona un cliente"}
                </p>
                <p className="mt-1 text-sm text-on-surface-variant">
                  {clienteId
                    ? "Puede que se haya eliminado. Elige otro de la lista."
                    : "Verás aquí sus mascotas, consentimientos y visitas."}
                </p>
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}
