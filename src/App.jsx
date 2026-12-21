import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { NavLink, Routes, Route, useLocation } from "react-router-dom";
import Dashboard from "./pages/Dashboard.jsx";
import Consentimiento from "./pages/Consentimiento.jsx";
import ConsentimientoConfirmar from "./pages/ConsentimientoConfirmar.jsx";
import ConsentimientoEditar from "./pages/ConsentimientoEditar.jsx";
import Ingreso from "./pages/Ingreso.jsx";
import Entrega from "./pages/Entrega.jsx";
import Clientes from "./pages/Clientes.jsx";
import Documentacion from "./pages/Documentacion.jsx";
import Login from "./pages/Login.jsx";
import VisitaIncidencias from "./pages/VisitaIncidencias.jsx";
import FirmaRemota from "./pages/FirmaRemota.jsx";
import LogoutButton from "./components/LogoutButton.jsx";
import BuscadorGlobal from "./components/BuscadorGlobal.jsx";
import ProtectedRoute from "./components/ProtectedRoute.jsx";
import Icon from "./components/Icon.jsx";
import { useAuth } from "./contexts/AuthContext.jsx";
import {
  guardarPreferencia,
  leerPreferencia,
  useTema,
} from "./lib/preferencias.js";
import { useDirty } from "./contexts/DirtyContext.jsx";

const tabs = [
  { to: "/", label: "Inicio", end: true, icon: "home" },
  { to: "/consentimiento", label: "1 · Consentimiento", icon: "draw" },
  { to: "/ingreso", label: "2 · Ingreso", icon: "login" },
  { to: "/entrega", label: "3 · Entrega", icon: "logout" },
  { to: "/clientes", label: "Clientes", icon: "pets" },
  { to: "/documentacion", label: "Documentación", icon: "folder" },
];

function seccionActual(pathname) {
  const t = [...tabs]
    .reverse()
    .find((t) => (t.end ? pathname === t.to : pathname.startsWith(t.to)));
  return t ? t.label : "";
}

const enlaceCls = (colapsado) =>
  `group relative flex min-h-11 items-center rounded-lg text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 ${
    colapsado ? "w-11 justify-center" : "gap-3 px-3"
  }`;
const enlaceInactivoCls =
  "text-on-surface-variant hover:bg-surface-ice hover:text-brand-700";

// Con el menú colapsado el nombre sigue en la página para lectores de pantalla y se ve al pasar el
// ratón o al enfocar con el teclado. `pl-3` une el icono y el rótulo para poder apuntar a él.
function Rotulo({ colapsado, children }) {
  if (!colapsado) return children;
  return (
    <span className="rotulo-menu pointer-events-none absolute left-full top-1/2 -translate-y-1/2 pl-3 opacity-0 group-hover:pointer-events-auto group-hover:opacity-100 group-focus-visible:opacity-100">
      <span className="block whitespace-nowrap rounded-lg border border-outline bg-surface-white px-3 py-2 text-sm font-semibold text-on-surface shadow-md">
        {children}
      </span>
    </span>
  );
}

function Nav({ onNavigate, primerEnlace, colapsado = false }) {
  return (
    <nav className="flex flex-col gap-1" aria-label="Secciones">
      {tabs.map((t, i) => (
        <NavLink
          key={t.to}
          to={t.to}
          end={t.end}
          ref={i === 0 ? primerEnlace : undefined}
          onClick={onNavigate}
          className={({ isActive }) =>
            `${enlaceCls(colapsado)} ${
              isActive ? "bg-brand-600 text-white" : enlaceInactivoCls
            }`
          }
        >
          <Icon name={t.icon} size={20} />
          <Rotulo colapsado={colapsado}>{t.label}</Rotulo>
        </NavLink>
      ))}
    </nav>
  );
}

function Marca({ colapsado = false }) {
  if (colapsado)
    return (
      // El PNG trae un 20 % de margen vacío por lado: `scale` lo compensa.
      <span className="placa-logo mx-auto flex h-11 w-11 items-center overflow-hidden">
        <img src="/favicon.png" alt="Mundo Mascotix" className="scale-160" />
      </span>
    );
  return (
    <div className="flex flex-col gap-2 px-3">
      <img
        src="/logo-full.jpg"
        alt="Mundo Mascotix"
        className="placa-logo h-12 w-fit rounded"
      />
      <div>
        <div className="font-display text-sm font-bold text-brand-600">
          DermoSpa Veterinario
        </div>
        <div className="text-xs text-on-surface-variant">
          Formularios de peluquería canina
        </div>
      </div>
    </div>
  );
}

function Shell({ children, tema, onCambiarTema }) {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const [abierto, setAbierto] = useState(false);
  const [colapsado, setColapsado] = useState(
    () => leerPreferencia("menu") === "colapsado",
  );
  const [rotulosOcultos, setRotulosOcultos] = useState(false);
  const botonMenu = useRef(null);
  const primerEnlace = useRef(null);
  const fueAbierto = useRef(false);

  useEffect(() => {
    if (abierto) {
      fueAbierto.current = true;
      primerEnlace.current?.focus();
      const onKey = (e) => e.key === "Escape" && setAbierto(false);
      window.addEventListener("keydown", onKey);
      return () => window.removeEventListener("keydown", onKey);
    }
    if (fueAbierto.current) botonMenu.current?.focus();
  }, [abierto]);

  // Escape quita el rótulo que tapa el contenido (WCAG 1.4.13).
  useEffect(() => {
    if (!colapsado) return;
    const onKey = (e) => e.key === "Escape" && setRotulosOcultos(true);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [colapsado]);

  function alternarMenu() {
    guardarPreferencia("menu", colapsado ? "expandido" : "colapsado");
    setColapsado(!colapsado);
  }

  return (
    <div className="min-h-screen">
      <aside
        id="menu-lateral"
        onPointerOver={() => setRotulosOcultos(false)}
        onFocus={() => setRotulosOcultos(false)}
        className={`fixed inset-y-0 left-0 z-30 hidden flex-col gap-5 bg-surface-white py-1.5 shadow-sm ring-1 ring-outline-variant/40 lg:flex ${
          colapsado ? "w-16" : "w-64"
        } ${rotulosOcultos ? "[&_.rotulo-menu]:opacity-0!" : ""}`}
      >
        <div className={colapsado ? "px-2.5" : "px-3"}>
          <button
            type="button"
            onClick={alternarMenu}
            aria-expanded={!colapsado}
            aria-controls="menu-lateral"
            className={`${enlaceCls(colapsado)} ${enlaceInactivoCls} ${colapsado ? "" : "w-full"}`}
          >
            <Icon
              name={colapsado ? "left_panel_open" : "left_panel_close"}
              size={20}
            />
            <Rotulo colapsado={colapsado}>
              {colapsado ? "Expandir menú" : "Colapsar menú"}
            </Rotulo>
          </button>
        </div>
        <Marca colapsado={colapsado} />
        <div className={colapsado ? "px-2.5" : "px-3"}>
          <Nav colapsado={colapsado} />
        </div>
      </aside>

      {abierto && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="absolute inset-0 bg-on-surface/40"
            onClick={() => setAbierto(false)}
            aria-hidden="true"
          />
          <aside
            id="menu-principal"
            className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] animate-[entrar_250ms_ease-out] flex-col gap-6 bg-surface-white py-5 shadow-xl"
          >
            <div className="flex items-start justify-between pr-2">
              <Marca />
              <button
                type="button"
                onClick={() => setAbierto(false)}
                aria-label="Cerrar menú"
                className="flex h-11 w-11 items-center justify-center rounded-lg text-on-surface-variant hover:bg-surface-ice"
              >
                <Icon name="close" size={24} />
              </button>
            </div>
            <div className="px-3">
              <Nav
                onNavigate={() => setAbierto(false)}
                primerEnlace={primerEnlace}
              />
            </div>
          </aside>
        </div>
      )}

      <div className={colapsado ? "lg:pl-16" : "lg:pl-64"}>
        <header className="sticky top-0 z-20 flex h-14 items-center gap-1 bg-surface-white/95 px-2 shadow-sm ring-1 ring-outline-variant/40 backdrop-blur sm:gap-2 sm:px-4 lg:px-8">
          <button
            ref={botonMenu}
            type="button"
            onClick={() => setAbierto(true)}
            aria-label="Abrir menú"
            aria-expanded={abierto}
            aria-controls="menu-principal"
            className="flex h-11 w-11 items-center justify-center rounded-lg text-on-surface hover:bg-surface-ice lg:hidden"
          >
            <Icon name="menu" size={24} />
          </button>
          <div className="min-w-0 flex-1 truncate font-display text-base font-semibold text-on-surface">
            {seccionActual(pathname)}
          </div>
          {user && <BuscadorGlobal />}
          <button
            type="button"
            onClick={onCambiarTema}
            aria-label={
              tema === "oscuro" ? "Activar modo claro" : "Activar modo oscuro"
            }
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-brand-700 transition hover:bg-surface-ice focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
          >
            <Icon
              name={tema === "oscuro" ? "light_mode" : "dark_mode"}
              size={20}
            />
          </button>
          <LogoutButton />
        </header>
        <main className="mx-auto max-w-7xl px-4 py-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}

// De layout: desmarca los cambios sin guardar antes de que se pueda escribir en la página que se
// abre, y antes de su propio efecto, que los vuelve a marcar si recibe un borrador.
function ScrollToTop() {
  const { pathname } = useLocation();
  const { setDirty } = useDirty();
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
    setDirty(false);
  }, [pathname, setDirty]);
  return null;
}

export default function App() {
  const { pathname } = useLocation();
  const { tema, cambiarTema } = useTema();
  const esRutaFirma = pathname.startsWith("/firmar/");

  if (pathname === "/login") {
    return <Login />;
  }

  if (esRutaFirma) {
    try {
      sessionStorage.setItem("pending_sign_url", pathname);
    } catch (_) {
      // Ignorar fallo de almacenamiento
    }
    return (
      <div className="min-h-screen bg-surface-ice">
        <ScrollToTop />
        <header className="flex h-16 items-center justify-center bg-surface-white shadow-sm ring-1 ring-outline-variant/40">
          <img
            src="/logo-full.jpg"
            alt="Mundo Mascotix"
            className="h-10 rounded"
          />
        </header>
        <main>
          <Routes>
            <Route
              path="/firmar/:token"
              element={
                <ProtectedRoute>
                  <FirmaRemota />
                </ProtectedRoute>
              }
            />
          </Routes>
        </main>
      </div>
    );
  }

  return (
    <Shell tema={tema} onCambiarTema={cambiarTema}>
      <ScrollToTop />
      <Routes>
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <Dashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/consentimiento"
          element={
            <ProtectedRoute>
              <Consentimiento />
            </ProtectedRoute>
          }
        />
        <Route
          path="/consentimiento/confirmar"
          element={
            <ProtectedRoute>
              <ConsentimientoConfirmar />
            </ProtectedRoute>
          }
        />
        <Route
          path="/consentimiento/:id/editar"
          element={
            <ProtectedRoute>
              <ConsentimientoEditar />
            </ProtectedRoute>
          }
        />
        <Route
          path="/documentacion"
          element={
            <ProtectedRoute>
              <Documentacion />
            </ProtectedRoute>
          }
        />
        <Route
          path="/ingreso"
          element={
            <ProtectedRoute>
              <Ingreso />
            </ProtectedRoute>
          }
        />
        <Route
          path="/entrega"
          element={
            <ProtectedRoute>
              <Entrega />
            </ProtectedRoute>
          }
        />
        <Route
          path="/entrega/:visitaId"
          element={
            <ProtectedRoute>
              <Entrega />
            </ProtectedRoute>
          }
        />
        <Route
          path="/visita/:visitaId/incidencias"
          element={
            <ProtectedRoute>
              <VisitaIncidencias />
            </ProtectedRoute>
          }
        />
        <Route
          path="/clientes/:clienteId?"
          element={
            <ProtectedRoute>
              <Clientes />
            </ProtectedRoute>
          }
        />
      </Routes>
    </Shell>
  );
}
