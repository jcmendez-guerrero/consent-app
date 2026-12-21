import { useEffect, useId, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useDB, useDBStatus, refetch } from "../lib/store";
import { buscar, normalizar } from "../lib/buscar";
import { useDirty } from "../contexts/DirtyContext";
import Icon from "./Icon";
import { DialogoConfirmar, Estado, inputCls } from "./ui";

const ETIQUETA = "Buscar clientes y mascotas";
const MAXIMO = 20;
const ATAJO = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘K" : "Ctrl K";

const rutaDe = ({ cliente, mascota }) =>
  `/clientes/${cliente.id}${mascota ? `?mascota=${mascota.id}` : ""}`;

function Opcion({ id, resultado, activa, onElegir }) {
  const { tipo, cliente, mascota } = resultado;
  const esMascota = tipo === "mascota";
  const detalle = esMascota
    ? [mascota.raza, `de ${cliente.nombre_apellidos}`]
    : [cliente.telefono, cliente.dni_nie];
  return (
    <li
      id={id}
      role="option"
      aria-selected={activa}
      onClick={onElegir}
      className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 py-2 ${
        activa
          ? "bg-brand-100 ring-2 ring-inset ring-brand-500"
          : "hover:bg-brand-50"
      }`}
    >
      <Icon
        name={esMascota ? "pets" : "person"}
        size={20}
        className="shrink-0 text-brand-600"
      />
      <span className="min-w-0 wrap-anywhere">
        <span className="block text-sm font-semibold text-on-surface">
          <span className="sr-only">{esMascota ? "Mascota" : "Cliente"}: </span>
          {esMascota ? mascota.nombre : cliente.nombre_apellidos}
        </span>
        <span className="block text-xs text-on-surface-variant">
          {detalle.filter(Boolean).join(" · ")}
        </span>
      </span>
    </li>
  );
}

export default function BuscadorGlobal() {
  const db = useDB();
  const { isLoading, loadError } = useDBStatus();
  const { dirty } = useDirty();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const idLista = useId();
  const campo = useRef(null);
  const lupa = useRef(null);
  const [texto, setTexto] = useState("");
  const [abierto, setAbierto] = useState(false);
  const [activa, setActiva] = useState(-1);
  const [expandido, setExpandido] = useState(false); // solo por debajo de 768 px
  const [rutaPendiente, setRutaPendiente] = useState(null);

  const resultados = useMemo(() => buscar(db, texto), [db, texto]);
  const opciones = resultados.slice(0, MAXIMO);
  const desplegado = abierto && normalizar(texto).length >= 2;
  const hayOpciones = desplegado && opciones.length > 0;
  const sinResultados = desplegado && !hayOpciones && !isLoading && !loadError;
  const idOpcion = (i) => `${idLista}-${i}`;

  function enfocar() {
    // Síncrono: iOS solo abre el teclado si el foco llega dentro del propio toque.
    flushSync(() => setExpandido(true));
    campo.current.focus();
  }

  useEffect(() => {
    function alPulsar(e) {
      if (
        !(e.ctrlKey || e.metaKey) ||
        e.altKey ||
        e.shiftKey ||
        e.key.toLowerCase() !== "k" ||
        document.querySelector(
          'dialog[open], [aria-modal="true"], #menu-principal',
        )
      )
        return;
      e.preventDefault();
      enfocar();
    }
    window.addEventListener("keydown", alPulsar);
    return () => window.removeEventListener("keydown", alPulsar);
  }, []);

  useEffect(() => {
    if (activa >= 0)
      document
        .getElementById(`${idLista}-${activa}`)
        ?.scrollIntoView({ block: "nearest" });
  }, [activa, idLista]);

  function escribir(valor) {
    setTexto(valor);
    setActiva(-1);
    setAbierto(true);
  }

  function limpiar() {
    escribir("");
    setExpandido(false);
  }

  function cerrar() {
    campo.current.focus();
    lupa.current.focus(); // sin efecto desde 768 px, donde no se ve
    limpiar();
  }

  function ir(ruta) {
    setRutaPendiente(null);
    limpiar();
    navigate(ruta);
  }

  function salirA(ruta) {
    if (dirty) setRutaPendiente(ruta);
    else ir(ruta);
  }

  function alTeclear(e) {
    if (e.key === "Escape") {
      if (desplegado) {
        e.preventDefault(); // el navegador borraría el texto
        setAbierto(false);
      } else if (expandido) cerrar();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setAbierto(true);
      const n = opciones.length;
      if (!hayOpciones) return;
      setActiva(
        e.key === "ArrowDown"
          ? (activa + 1) % n
          : (activa <= 0 ? n : activa) - 1,
      );
    } else if (e.key === "Enter" && hayOpciones) {
      e.preventDefault();
      salirA(rutaDe(opciones[activa] ?? opciones[0]));
    }
  }

  function alSalirElFoco(e) {
    if (e.currentTarget.contains(e.relatedTarget)) return;
    setAbierto(false);
    // Con el diálogo abierto el campo se conserva, por si se cancela.
    if (e.relatedTarget && !rutaPendiente) setExpandido(false);
  }

  return (
    <>
      <button
        ref={lupa}
        type="button"
        onClick={enfocar}
        aria-label={ETIQUETA}
        aria-expanded={expandido}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-brand-700 hover:bg-surface-ice focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 md:hidden"
      >
        <Icon name="search" size={24} />
      </button>

      <div
        role="search"
        onBlur={alSalirElFoco}
        className={`${
          expandido ? "flex" : "hidden"
        } absolute inset-0 z-10 items-center gap-1 bg-surface-white px-2 md:relative md:inset-auto md:flex md:w-72 md:bg-transparent md:px-0 lg:w-96`}
      >
        <div className="relative flex-1">
          <Icon
            name="search"
            size={20}
            className="pointer-events-none absolute inset-y-0 left-3 my-auto text-on-surface-variant"
          />
          <input
            ref={campo}
            type="search"
            role="combobox"
            autoComplete="off"
            aria-label={ETIQUETA}
            aria-keyshortcuts="Control+K Meta+K"
            aria-autocomplete="list"
            aria-expanded={hayOpciones}
            aria-controls={hayOpciones ? idLista : undefined}
            aria-activedescendant={
              hayOpciones && activa >= 0 ? idOpcion(activa) : undefined
            }
            placeholder="Cliente o mascota…"
            value={texto}
            onChange={(e) => escribir(e.target.value)}
            onFocus={() => setAbierto(true)}
            onClick={() => setAbierto(true)}
            onKeyDown={alTeclear}
            className={`${inputCls} pl-10`}
          />
          {!texto && (
            <kbd
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-3 my-auto hidden h-6 rounded border border-outline-variant bg-surface-ice px-1.5 font-sans text-xs leading-5.5 text-on-surface-variant md:pointer-fine:block"
            >
              {ATAJO}
            </kbd>
          )}
        </div>
        <button
          type="button"
          onClick={cerrar}
          aria-label="Cerrar búsqueda"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-on-surface-variant hover:bg-surface-ice focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 md:hidden"
        >
          <Icon name="close" size={24} />
        </button>

        <p role="status" className="sr-only">
          {hayOpciones &&
            (resultados.length === 1
              ? "1 resultado"
              : `${resultados.length} resultados`)}
          {sinResultados && "Sin resultados"}
        </p>

        {desplegado && (
          <div
            // Evita que el campo pierda el foco al pulsar en la lista.
            onMouseDown={(e) => e.preventDefault()}
            className="absolute inset-x-2 top-full mt-1 max-h-[min(28rem,calc(100dvh-5rem))] overflow-y-auto rounded-xl bg-surface-white p-2 shadow-xl ring-1 ring-outline-variant md:left-auto md:right-0 md:w-96"
          >
            {hayOpciones && (
              <ul id={idLista} role="listbox" aria-label="Resultados">
                {opciones.map((r, i) => (
                  <Opcion
                    key={r.mascota?.id ?? r.cliente.id}
                    id={idOpcion(i)}
                    resultado={r}
                    activa={i === activa}
                    onElegir={() => salirA(rutaDe(r))}
                  />
                ))}
              </ul>
            )}
            {resultados.length > MAXIMO && (
              <p className="px-3 py-2 text-xs text-on-surface-variant">
                Se muestran {MAXIMO} de {resultados.length}. Afina la búsqueda.
              </p>
            )}
            {!hayOpciones && isLoading && (
              <Estado tipo="cargando" mensaje="Cargando datos…" />
            )}
            {!hayOpciones && !isLoading && loadError && (
              <Estado
                tipo="error"
                mensaje="No se han podido cargar los datos. Comprueba tu conexión."
                onReintentar={() => {
                  campo.current.focus();
                  return refetch();
                }}
              />
            )}
            {sinResultados && (
              <div className="px-3 py-4 text-center text-sm text-on-surface-variant">
                <p>Sin resultados</p>
                <Link
                  to="/consentimiento"
                  onClick={(e) => {
                    e.preventDefault();
                    if (pathname === "/consentimiento") cerrar();
                    else salirA("/consentimiento");
                  }}
                  className="inline-flex min-h-11 items-center rounded-lg px-3 font-semibold text-brand-700 underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
                >
                  Registrar nuevo cliente
                </Link>
              </div>
            )}
          </div>
        )}
      </div>

      {rutaPendiente && (
        <DialogoConfirmar
          titulo="¿Salir sin guardar?"
          confirmar="Salir sin guardar"
          peligro
          onConfirmar={() => ir(rutaPendiente)}
          onCancelar={() => setRutaPendiente(null)}
        >
          Tienes cambios sin guardar en esta pantalla. Si sales, se perderán.
        </DialogoConfirmar>
      )}
    </>
  );
}
