import { useState } from "react";
import { useAuth } from "../contexts/AuthContext";
import { useDirty } from "../contexts/DirtyContext";
import Icon from "./Icon";
import { DialogoConfirmar } from "./ui";

function doLogout() {
  window.location.href = `/.auth/logout?post_logout_redirect_uri=${encodeURIComponent("/#/login?logout=1")}`;
}

export default function LogoutButton() {
  const { user } = useAuth();
  const { dirty } = useDirty();
  const [showConfirm, setShowConfirm] = useState(false);

  if (!user) return null;

  function handleClick() {
    if (dirty) {
      setShowConfirm(true);
    } else {
      doLogout();
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        aria-label="Cerrar sesión"
        className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-lg px-3 text-sm font-semibold text-brand-700 transition hover:bg-surface-ice focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
      >
        <Icon name="logout" size={20} />
        <span className="hidden sm:inline">Cerrar sesión</span>
      </button>

      {showConfirm && (
        <DialogoConfirmar
          titulo="¿Cerrar sesión?"
          confirmar="Cerrar sesión de todas formas"
          peligro
          onConfirmar={doLogout}
          onCancelar={() => setShowConfirm(false)}
        >
          Tienes cambios sin guardar. Si cierras sesión, se perderán.
        </DialogoConfirmar>
      )}
    </>
  );
}
