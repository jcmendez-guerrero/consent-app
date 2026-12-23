import { useLayoutEffect, useState, useSyncExternalStore } from "react";
import { useLocation } from "react-router-dom";

// Preferencias de pantalla de este dispositivo (spec 013, data-model.md). Nunca datos personales.
export function leerPreferencia(clave) {
  try {
    return localStorage.getItem(`dermospa.${clave}`);
  } catch {
    return null; // almacenamiento bloqueado
  }
}

export function guardarPreferencia(clave, valor) {
  try {
    localStorage.setItem(`dermospa.${clave}`, valor);
  } catch {
    // Almacenamiento bloqueado: la elección dura hasta recargar.
  }
}

// La página de firma del tutor es siempre clara; después manda lo elegido y, si no, el dispositivo.
export function temaEnVigor({ esFirma, elegido, dispositivoOscuro }) {
  if (esFirma || elegido === "claro") return "claro";
  return elegido === "oscuro" || dispositivoOscuro ? "oscuro" : "claro";
}

const consultaOscuro = () => window.matchMedia("(prefers-color-scheme: dark)");

function suscribir(avisar) {
  const consulta = consultaOscuro();
  consulta.addEventListener("change", avisar);
  return () => consulta.removeEventListener("change", avisar);
}

// index.html aplica la misma regla antes del primer pintado: si cambia una, cambia la otra.
export function useTema() {
  const { pathname } = useLocation();
  const [elegido, setElegido] = useState(() => leerPreferencia("tema"));
  const dispositivoOscuro = useSyncExternalStore(
    suscribir,
    () => consultaOscuro().matches,
  );
  const tema = temaEnVigor({
    // La ruta real cuenta mientras main.jsx redirige /firmar/… a #/firmar/…
    esFirma: [pathname, window.location.pathname].some((r) =>
      r.startsWith("/firmar/"),
    ),
    elegido,
    dispositivoOscuro,
  });

  useLayoutEffect(() => {
    if (tema === "oscuro") document.documentElement.dataset.tema = tema;
    else delete document.documentElement.dataset.tema;
  }, [tema]);

  function cambiarTema() {
    const nuevo = tema === "oscuro" ? "claro" : "oscuro";
    setElegido(nuevo);
    guardarPreferencia("tema", nuevo);
  }

  return { tema, cambiarTema };
}
