import { Navigate, useSearchParams, useLocation } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { Aviso, Estado } from "../components/ui";
import Icon from "../components/Icon";

export default function Login() {
  const { user, loading } = useAuth();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const loggedOut = searchParams.get("logout") === "1";

  let savedSignUrl = null;
  try {
    savedSignUrl = sessionStorage.getItem("pending_sign_url");
  } catch (_) {
    // Ignorar fallo de almacenamiento
  }

  const returnUrl =
    searchParams.get("returnUrl") ||
    searchParams.get("post_login_redirect_uri") ||
    location.state?.from?.pathname ||
    savedSignUrl ||
    "/";

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-surface-ice">
        <Estado tipo="cargando" mensaje="Cargando…" />
      </main>
    );
  }

  if (user) {
    try {
      sessionStorage.removeItem("pending_sign_url");
    } catch (_) {
      // Ignorar fallo de almacenamiento
    }
    return <Navigate to={returnUrl} replace />;
  }

  const fullRedirectUri =
    window.location.origin + "/#" + returnUrl.replace(/^\/?#?/, "/");
  const loginHref = `/.auth/login/aad?post_login_redirect_uri=${encodeURIComponent(fullRedirectUri)}`;

  return (
    <main className="flex min-h-screen items-center justify-center bg-surface-ice px-4">
      <div className="w-full max-w-sm rounded-xl bg-surface-white p-8 shadow-sm ring-1 ring-outline-variant/40">
        <div className="mb-6 flex flex-col items-center gap-2">
          <img
            src="/logo-full.jpg"
            alt="Mundo Mascotix"
            className="placa-logo h-16 rounded"
          />
          <div className="text-center">
            <h1 className="font-display text-2xl font-bold text-on-surface">
              DermoSpa Veterinario
            </h1>
            <div className="text-sm text-on-surface-variant">
              Formularios de peluquería canina
            </div>
          </div>
        </div>

        {loggedOut && (
          <div className="mb-4">
            <Aviso tipo="ok">Has cerrado sesión correctamente</Aviso>
          </div>
        )}

        <a
          href={loginHref}
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-brand-600 px-5 py-2.5 text-base font-semibold text-white shadow-sm transition hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 focus-visible:ring-offset-2"
        >
          <Icon name="login" size={20} />
          Iniciar sesión
        </a>
      </div>
    </main>
  );
}
