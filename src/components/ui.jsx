// Piezas de UI compartidas, pensadas para uso táctil en tablet (diseño Stitch, spec 010).
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import Icon from "./Icon";

export function Card({ title, subtitle, children, className = "" }) {
  return (
    <section
      className={`rounded-xl bg-surface-white p-6 shadow-sm ring-1 ring-outline-variant/40 ${className}`}
    >
      {title && (
        <h2 className="font-display text-xl font-semibold text-on-surface">
          {title}
        </h2>
      )}
      {subtitle && (
        <p className="mb-4 mt-1 text-sm text-on-surface-variant">{subtitle}</p>
      )}
      {!subtitle && title && <div className="mb-4" />}
      {children}
    </section>
  );
}

export function Field({ label, required, error, children }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold text-on-surface">
        {label}
        {required && <span className="text-danger"> *</span>}
      </span>
      <div className={error ? "rounded-lg ring-2 ring-danger" : ""}>
        {children}
      </div>
      {error && (
        <p className="mt-1.5 flex items-center gap-1 text-sm font-semibold text-danger">
          <Icon name="error" size={16} />
          {error}
        </p>
      )}
    </label>
  );
}

export const inputCls =
  "min-h-11 w-full rounded-lg border border-outline bg-surface-white px-3 py-2 text-base text-on-surface focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-300";

export function TextInput(props) {
  return <input className={inputCls} {...props} />;
}

export function CheckBlock({
  titulo,
  texto,
  checked,
  onChange,
  obligatoria,
  labelAcepto = "He leído y acepto",
}) {
  return (
    <div
      className={`rounded-xl border p-4 transition ${
        checked
          ? "border-brand-600 bg-info-subtle"
          : "border-outline-variant bg-surface-white"
      }`}
    >
      <h3 className="mb-1 flex items-center gap-2 font-semibold text-on-surface">
        {checked && (
          <Icon name="check_circle" size={20} className="text-brand-600" />
        )}
        {titulo}
      </h3>
      <p className="mb-3 text-sm leading-relaxed text-on-surface-variant">
        {texto}
      </p>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-semibold text-on-surface">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="h-6 w-6 accent-brand-600"
        />
        {labelAcepto}
        {obligatoria && <span className="text-danger">*</span>}
      </label>
    </div>
  );
}

// Cláusula obligatoria con respuesta explícita: null (sin responder), 'acepta' o 'rechaza'.
export function ClauseBlock({ titulo, texto, value, onChange }) {
  const boton =
    "inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-5 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300";
  return (
    <div
      className={`rounded-xl border p-4 transition ${
        value === "acepta"
          ? "border-success bg-success-subtle"
          : value === "rechaza"
            ? "border-danger bg-danger-subtle"
            : "border-outline-variant bg-surface-white"
      }`}
    >
      <h3 className="mb-1 font-semibold text-on-surface">{titulo}</h3>
      <p className="mb-3 text-sm leading-relaxed text-on-surface-variant">
        {texto}
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => onChange(value === "acepta" ? null : "acepta")}
          className={`${boton} ${
            value === "acepta"
              ? "border-success bg-success text-white"
              : "border-outline-variant bg-surface-white text-brand-700 hover:bg-success-subtle"
          }`}
        >
          {value === "acepta" && <Icon name="check_circle" size={18} />}
          Acepto
        </button>
        <button
          type="button"
          onClick={() => onChange(value === "rechaza" ? null : "rechaza")}
          className={`${boton} ${
            value === "rechaza"
              ? "border-danger bg-danger text-white"
              : "border-outline-variant bg-surface-white text-brand-700 hover:bg-danger-subtle"
          }`}
        >
          {value === "rechaza" && <Icon name="cancel" size={18} />}
          No acepto
        </button>
      </div>
    </div>
  );
}

export function PrimaryButton({ children, ...props }) {
  return (
    <button
      className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-brand-600 px-5 py-2.5 text-base font-semibold text-white shadow-sm transition hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40"
      {...props}
    >
      {children}
    </button>
  );
}

// Keeps the primary action and its error on screen on long forms (FR-008).
// Children keep their page margins elsewhere, so they are reset; buttons are compacted to keep the bar short on a tablet.
export function ActionBar({ children }) {
  return (
    <div className="sticky bottom-0 z-10 mt-4 flex flex-col gap-2 rounded-xl border border-outline-variant bg-surface-white/95 p-3 shadow-sm backdrop-blur *:m-0 [&_button]:px-4 [&_button]:py-2 [&_button]:text-sm">
      {children}
    </div>
  );
}

export function SecondaryButton({ children, className = "", ...props }) {
  return (
    <button
      type="button"
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-outline-variant bg-surface-white px-5 py-2 text-base font-semibold text-brand-700 transition hover:bg-surface-ice focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 disabled:cursor-not-allowed disabled:opacity-40 ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function Chip({ active, children, ...props }) {
  return (
    <button
      type="button"
      className={`min-h-11 rounded-full border px-4 py-2 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 ${
        active
          ? "border-brand-600 bg-brand-600 text-white"
          : "border-outline-variant bg-surface-white text-brand-700 hover:bg-brand-50"
      }`}
      {...props}
    >
      {children}
    </button>
  );
}

const AVISO = {
  info: ["border-info/30 bg-info-subtle text-info", "info"],
  error: ["border-danger/30 bg-danger-subtle text-danger", "error"],
  ok: ["border-success/30 bg-success-subtle text-success", "check_circle"],
  warning: ["border-warning/30 bg-warning-subtle text-on-surface", "warning"],
};

export function Aviso({ tipo = "info", children }) {
  const [cls, icono] = AVISO[tipo] || AVISO.info;
  return (
    <div
      role={tipo === "error" ? "alert" : undefined}
      className={`flex items-start gap-2 rounded-lg border px-4 py-3 text-sm font-medium ${cls}`}
    >
      <Icon
        name={icono}
        size={20}
        className={tipo === "warning" ? "text-warning" : ""}
      />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

const BADGE = {
  info: "bg-info-subtle text-info",
  ok: "bg-success-subtle text-success",
  warning: "bg-warning-subtle text-on-surface",
  error: "bg-danger-subtle text-danger",
};

export function Badge({ tipo = "info", children }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${BADGE[tipo] || BADGE.info}`}
    >
      {children}
    </span>
  );
}

// Estado de una lista o pantalla que carga datos: cargando, vacío o error (con reintento).
export function Estado({ tipo, mensaje, onReintentar }) {
  const icono =
    tipo === "cargando" ? "refresh" : tipo === "error" ? "error" : "info";
  return (
    <div
      role={tipo === "error" ? "alert" : "status"}
      className="flex flex-col items-center gap-3 py-10 text-center"
    >
      <Icon
        name={icono}
        size={32}
        className={
          tipo === "cargando"
            ? "animate-spin text-brand-600"
            : tipo === "error"
              ? "text-danger"
              : "text-outline"
        }
      />
      <p
        className={`text-sm ${tipo === "error" ? "font-semibold text-danger" : "text-on-surface-variant"}`}
      >
        {mensaje}
      </p>
      {tipo === "error" && onReintentar && (
        // El fallo del reintento ya se refleja en el estado; evita un rechazo sin capturar.
        <SecondaryButton
          onClick={() => Promise.resolve(onReintentar()).catch(() => {})}
        >
          <Icon name="refresh" size={18} />
          Reintentar
        </SecondaryButton>
      )}
    </div>
  );
}

// Confirmación en un <dialog> nativo. `onConfirmar` puede ser asíncrona: si falla, el motivo se
// muestra dentro y el diálogo sigue abierto; si termina bien, quien lo abre lo cierra.
export function DialogoConfirmar({
  titulo,
  children,
  confirmar,
  peligro,
  onConfirmar,
  onCancelar,
}) {
  const dialogo = useRef(null);
  const idTitulo = useId();
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");

  // De layout, para cerrarlo antes de que salga del DOM: así el foco vuelve al botón que lo abrió.
  useLayoutEffect(() => {
    const d = dialogo.current;
    d.showModal(); // el foco va al primer control: Cancelar
    return () => d.close();
  }, []);

  // Al deshabilitarse los botones el foco se pierde; tras un fallo vuelve a Cancelar.
  useEffect(() => {
    if (error) dialogo.current.querySelector("button")?.focus();
  }, [error]);

  async function alConfirmar() {
    setOcupado(true);
    setError("");
    try {
      await onConfirmar();
      setOcupado(false);
    } catch (e) {
      setError(e.message);
      setOcupado(false);
    }
  }

  return (
    <dialog
      ref={dialogo}
      aria-labelledby={idTitulo}
      onCancel={(e) => {
        e.preventDefault();
        if (!ocupado) onCancelar();
      }}
      onClose={() => {
        // El navegador cierra igualmente con un segundo Escape seguido.
        const d = dialogo.current;
        if (!d || d.open) return;
        if (ocupado) d.showModal();
        else onCancelar();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-xl bg-surface-white p-6 text-on-surface shadow-xl backdrop:bg-on-surface/40"
    >
      <h2 id={idTitulo} className="mb-2 font-display text-xl font-semibold">
        {titulo}
      </h2>
      <div className="mb-5 text-sm text-on-surface-variant">{children}</div>
      {error && (
        <div className="mb-4">
          <Aviso tipo="error">{error}</Aviso>
        </div>
      )}
      <div className="flex flex-wrap gap-3">
        <SecondaryButton
          className="flex-1"
          disabled={ocupado}
          onClick={onCancelar}
        >
          Cancelar
        </SecondaryButton>
        <button
          type="button"
          disabled={ocupado}
          onClick={alConfirmar}
          className={`min-h-11 flex-1 rounded-lg px-5 py-2 text-base font-semibold text-white transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40 ${
            peligro
              ? "bg-danger hover:opacity-90"
              : "bg-brand-600 hover:bg-brand-700"
          }`}
        >
          {ocupado ? "Un momento…" : confirmar}
        </button>
      </div>
    </dialog>
  );
}
