import { useState } from "react";
import { useAuth } from "../contexts/AuthContext";
import { useDirty } from "../contexts/DirtyContext";
import Icon from "./Icon";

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
        <ConfirmLogoutDialog
          onConfirm={doLogout}
          onCancel={() => setShowConfirm(false)}
        />
      )}
    </>
  );
}

function ConfirmLogoutDialog({ onConfirm, onCancel }) {
  function handleKeyDown(e) {
    if (e.key === "Escape") onCancel();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/40 px-4"
      onKeyDown={handleKeyDown}
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-logout-heading"
    >
      <div className="w-full max-w-sm rounded-xl bg-surface-white p-6 shadow-xl">
        <h2
          id="confirm-logout-heading"
          className="mb-2 font-display text-xl font-semibold text-on-surface"
        >
          ¿Cerrar sesión?
        </h2>
        <p className="mb-5 text-sm text-on-surface-variant">
          Tienes cambios sin guardar. Si cierras sesión, se perderán.
        </p>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={onCancel}
            autoFocus
            className="min-h-11 flex-1 rounded-lg border border-outline-variant bg-surface-white px-4 py-2 text-sm font-semibold text-brand-700 transition hover:bg-surface-ice"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="min-h-11 flex-1 rounded-lg bg-danger px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90"
          >
            Cerrar sesión de todas formas
          </button>
        </div>
      </div>
    </div>
  );
}
