import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import {
  crearSesionFirma,
  consultarSesionFirma,
  cancelarSesionFirma,
} from "../lib/store";
import { Aviso, Badge } from "./ui";
import Icon from "./Icon";

export default function DispositivoFirma({
  tipo,
  payload,
  onFirmada,
  onUsarPapel,
  onCerrar,
}) {
  const [sesion, setSesion] = useState(null);
  const [qrUrl, setQrUrl] = useState(null);
  const [estado, setEstado] = useState("iniciando"); // iniciando, esperando, conectada, firmada, expirada, error
  const [errorMsg, setErrorMsg] = useState("");
  const [intento, setIntento] = useState(0);

  const sesionIdRef = useRef(null);
  const completadoRef = useRef(false);

  useEffect(() => {
    let cancelado = false;

    async function iniciar() {
      try {
        const res = await crearSesionFirma({ tipo, payload });
        if (cancelado) return;
        sesionIdRef.current = res.id;
        setSesion(res);

        const urlCompleta = window.location.origin + res.url;
        const dataUrl = await QRCode.toDataURL(urlCompleta, {
          width: 260,
          margin: 1.5,
          color: { dark: "#002028", light: "#ffffff" },
        });
        if (cancelado) return;
        setQrUrl(dataUrl);
        setEstado("esperando");
      } catch (err) {
        if (cancelado) return;
        console.error(err);
        setErrorMsg("Sin conexión con el servidor");
        setEstado("error");
      }
    }

    iniciar();

    return () => {
      cancelado = true;
      // Si se desmonta sin completar la firma, cancelar en el servidor
      if (sesionIdRef.current && !completadoRef.current) {
        cancelarSesionFirma(sesionIdRef.current).catch(() => {
          // Ignorar fallo al cancelar
        });
      }
    };
  }, [tipo, payload, intento]);

  useEffect(() => {
    if (
      !sesion?.id ||
      estado === "firmada" ||
      estado === "expirada" ||
      estado === "error"
    ) {
      return;
    }

    const timer = setInterval(async () => {
      try {
        const info = await consultarSesionFirma(sesion.id);
        // Dos sondeos en vuelo (p. ej. pestaña en segundo plano) verían "firmada": solo el primero actúa.
        if (completadoRef.current) return;
        if (info.estado === "firmada") {
          completadoRef.current = true;
          setEstado("firmada");
          clearInterval(timer);
          onFirmada?.(info.resultado, sesion.id);
        } else if (info.estado === "conectada") {
          setEstado("conectada");
        } else if (info.estado === "expirada" || info.estado === "cancelada") {
          setEstado("expirada");
          clearInterval(timer);
        }
      } catch (err) {
        console.error("Error en polling de firma:", err);
      }
    }, 2000);

    return () => clearInterval(timer);
  }, [sesion?.id, estado, onFirmada]);

  function handleCerrar() {
    if (sesionIdRef.current && !completadoRef.current) {
      cancelarSesionFirma(sesionIdRef.current).catch(() => {});
    }
    onCerrar?.();
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/60 p-4"
    >
      <div className="w-full max-w-md rounded-xl bg-surface-white p-6 shadow-2xl text-center">
        <h3 className="font-display text-lg font-bold text-on-surface">
          {tipo === "ingreso_combinado"
            ? "Consentimiento e ingreso: firma única en el dispositivo"
            : "Firma en dispositivo de la tienda"}
        </h3>

        {estado === "iniciando" && (
          <div className="py-12 text-sm text-on-surface-variant font-medium">
            Generando sesión de firma segura…
          </div>
        )}

        {estado === "esperando" && (
          <div className="mt-4 space-y-4">
            <p className="text-sm text-brand-600">
              Escanea este código QR con el móvil o tablet de la tienda para que
              el tutor revise y firme:
            </p>
            {qrUrl && (
              <div className="flex justify-center">
                <img
                  src={qrUrl}
                  alt="QR para firmar en tablet"
                  className="rounded-xl border border-outline-variant shadow-sm"
                />
              </div>
            )}
            <Badge tipo="info">Esperando conexión del dispositivo…</Badge>
          </div>
        )}

        {estado === "conectada" && (
          <div className="py-8 space-y-3">
            <Badge tipo="ok">Dispositivo conectado</Badge>
            <p className="text-sm text-brand-600">
              Esperando la revisión y firma del tutor en el dispositivo…
            </p>
          </div>
        )}

        {estado === "firmada" && (
          <div className="py-8 space-y-3">
            <Icon
              name="check_circle"
              size={40}
              className="mx-auto text-success"
            />
            <p className="text-base font-bold text-success">
              ¡Documento firmado!
            </p>
            <p className="text-sm text-brand-600">
              Procesando y guardando datos…
            </p>
          </div>
        )}

        {estado === "expirada" && (
          <div className="py-6 space-y-4">
            <Aviso tipo="warning">Sesión caducada</Aviso>
            <p className="text-xs text-on-surface-variant">
              Han transcurrido 10 minutos de inactividad o la sesión fue
              cerrada.
            </p>
            <div className="flex justify-center gap-3">
              <button
                type="button"
                onClick={() => setIntento((n) => n + 1)}
                className="min-h-11 rounded-lg bg-brand-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-brand-700"
              >
                Reintentar
              </button>
              <button
                type="button"
                onClick={onUsarPapel}
                className="min-h-11 rounded-lg border border-brand-300 px-4 py-2.5 text-xs font-semibold text-brand-700 hover:bg-brand-50"
              >
                Usar papel
              </button>
            </div>
          </div>
        )}

        {estado === "error" && (
          <div className="py-6 space-y-4">
            <Aviso tipo="error">{errorMsg}</Aviso>
            <div className="flex justify-center gap-3">
              <button
                type="button"
                onClick={() => setIntento((n) => n + 1)}
                className="min-h-11 rounded-lg bg-brand-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-brand-700"
              >
                Reintentar
              </button>
              <button
                type="button"
                onClick={onUsarPapel}
                className="min-h-11 rounded-lg border border-brand-300 px-4 py-2.5 text-xs font-semibold text-brand-700 hover:bg-brand-50"
              >
                Usar papel
              </button>
            </div>
          </div>
        )}

        <div className="mt-6 pt-4 border-t border-outline-variant flex justify-between gap-3">
          <button
            type="button"
            onClick={onUsarPapel}
            className="text-xs font-semibold text-brand-600 hover:text-on-surface"
          >
            Cambiar a firma en papel
          </button>
          <button
            type="button"
            onClick={handleCerrar}
            className="min-h-11 rounded-lg border border-outline-variant px-4 py-2 text-xs font-semibold text-brand-700 hover:bg-brand-100"
          >
            Cancelar
          </button>
        </div>
      </div>
    </div>
  );
}
