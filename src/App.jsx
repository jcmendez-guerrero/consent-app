import { useEffect, useRef, useState } from "react";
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
import ProtectedRoute from "./components/ProtectedRoute.jsx";
import Icon from "./components/Icon.jsx";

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

function Nav({ onNavigate, primerEnlace }) {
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
            `flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 ${
              isActive
                ? "bg-brand-600 text-white"
                : "text-on-surface-variant hover:bg-surface-ice hover:text-brand-700"
            }`
          }
        >
          <Icon name={t.icon} size={20} />
          {t.label}
        </NavLink>
      ))}
    </nav>
  );
}

function Marca() {
  return (
    <div className="flex flex-col gap-2 px-3">
      <img
        src="/logo-full.jpg"
        alt="Mundo Mascotix"
        className="h-12 w-fit rounded"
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

function Shell({ children }) {
  const { pathname } = useLocation();
  const [abierto, setAbierto] = useState(false);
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

  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col gap-6 bg-surface-white py-5 shadow-sm ring-1 ring-outline-variant/40 lg:flex">
        <Marca />
        <div className="px-3">
          <Nav />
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

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-2 bg-surface-white/95 px-2 shadow-sm ring-1 ring-outline-variant/40 backdrop-blur sm:px-4 lg:px-8">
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
          <LogoutButton />
        </header>
        <main className="mx-auto max-w-6xl px-4 py-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export default function App() {
  const { pathname } = useLocation();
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
    <Shell>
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
          path="/clientes"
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
