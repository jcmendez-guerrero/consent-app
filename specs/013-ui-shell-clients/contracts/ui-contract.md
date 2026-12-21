# UI Contract: Themes, Shell, Search and Clientes

**Feature**: 013-ui-shell-clients | **Date**: 2026-12-19

Extends `specs/010-modern-ui-redesign/contracts/ui-contract.md`. Where they differ, this one wins.

## 1. Dark token values (`src/index.css`, `[data-tema="oscuro"]`)

| Token | Light (today) | Dark |
|-------|---------------|------|
| `surface-ice` (page) | #F2F8F9 | #00171D |
| `surface-white` (cards, bars) | #FFFFFF | #042630 |
| `brand-50` | #F2F8F9 | #08303D |
| `brand-100` | #DCECEF | #083642 |
| `brand-200` | #B7D9DF | #0B404E |
| `brand-300`, `brand-500` | unchanged | unchanged |
| `brand-600`, `brand-700` as background | #016581, #015068 | unchanged |
| `brand-600`, `brand-700` as text | same as background | #4CC3E6 |
| `on-surface` as text | #002028 | #E2F2F7 |
| `on-surface` as background (dialog backdrop) | #002028 | unchanged |
| `on-surface-variant` | #3F484D | #9BB8C2 |
| `outline` | #6F787D | #7E9DA8 |
| `outline-variant` (dividers) | #BFC8CD | #13424F |
| `success`, `danger` as background | #2B774B, #B3261E | unchanged |
| `success`, `danger` as text and border | same as background | #4ADE80, #F87171 |
| `warning`, `info` | #C87D0E, #016581 | #FBBF24, #5CC8E6 |
| `success-subtle`, `warning-subtle` | unchanged | #0D3326, #38280B |
| `danger-subtle`, `info-subtle` | unchanged | #3B1517, #08303D |
| `sev-*` | unchanged | unchanged |

Rules:

- `body` uses the text version of `on-surface`.
- Borders and rings that mark a selected item (`border-brand-600`) follow the text value in dark mode.
- The focus ring (`ring-brand-300`) is `brand-500` in light and `brand-300` in dark, set with `--ring-color-brand-300`.
- The gap colour of focus rings matches the surface in dark mode instead of white.
- Text fields use `outline` as border in both themes.
- No `dark:` classes and no colour literals in pages or components (the two exceptions of spec 010 stay).

## 2. Top bar (staff screens)

Order: menu button (below 1024 px), section title, search, theme button, sign out.

| Control | Behaviour |
|---------|-----------|
| Theme button | Name says the action: "Activar modo oscuro" or "Activar modo claro" |
| Search, from 768 px | Field always visible, label "Buscar clientes y mascotas", shortcut hint hidden on touch devices |
| Search, below 768 px | Icon button; opens the field across the bar, with a close button |

## 3. Search (`BuscadorGlobal`)

| Event | Result |
|-------|--------|
| Ctrl+K or ⌘K | Focus goes to the field, unless a dialog is open |
| 2 or more useful characters | List opens; the number of results is announced |
| Up, Down, Enter | Move through options; open the active one (the first one if none is active) |
| Escape | Closes the list; on narrow screens a second press closes the field |
| Choose a client | Goes to `/clientes/{id}` |
| Choose a pet | Goes to `/clientes/{id}?mascota={id}` |
| Choose with unsaved changes | "¿Salir sin guardar?"; cancelling returns to the form with everything kept |
| No match | "Sin resultados" and a link "Registrar nuevo cliente" to `/consentimiento`, also with the unsaved check; if that form is already open, it only closes the search |
| Data loading, or failed | "Cargando datos…", or the error with "Reintentar"; never "Sin resultados" |

After opening a result, the field is cleared and the list closed. Each option is at least 44 px tall and shows an icon, the
name, and: for a client, phone and DNI/NIE; for a pet, breed and owner.

## 4. Side menu (from 1024 px)

- Button "Colapsar menú" / "Expandir menú" with `aria-expanded`, at the top of the menu.
- Collapsed: 64 px wide, 44 × 44 px links, current section filled, name shown on hover and keyboard focus.
- The drawer below 1024 px is unchanged and always shows full labels.

## 5. Clientes

**List**: heading with the total, filter field with a visible label, "Sin consentimiento" toggle, result count, entries.
An entry is a link with: name; phone (or DNI/NIE if there is none); pet names; and a "Falta consentimiento" badge when it
applies. The open client has `aria-current="true"`.

**Record**, top to bottom:

1. Back to list (below 1024 px), then client name, DNI/NIE, phone and email. Phone and email are links to call and write.
2. Pet tabs when there is more than one pet, operated with arrow keys.
3. Pet summary: name, species, breed, age, weight and microchip, skipping what is missing.
4. Consent card: status in words, paper or digital, photo authorization. Without an active consent, the primary action is
   "Firmar consentimiento". With one: "Descargar PDF", "Editar", "Subir en papel" and, set apart, "Revocar".
5. Visits, newest first, with date, services and status.
6. Treatment history, loaded on request.
7. "Datos y privacidad": "Exportar datos" and "Eliminar cliente", set apart from the rest.

**States**: nothing selected (from 1024 px, "Selecciona un cliente"); no clients; no matches, with "Quitar filtros"; not
found; loading (only when there is no data yet, so saving does not blank the page); error with retry.

**Actions**: each shows that it is in progress and cannot be pressed twice. A failure appears next to it and changes
nothing on screen. After deleting, the page returns to `/clientes` and a message confirms it.

**Uncertain result**: revoking and deleting save first and then reload the data, so an error does not prove that nothing
was saved. After an error, reload once and read the result: if the client is gone or the consent is revoked, treat it as
done; if not, show the failure. If the reload fails too, say "No se ha podido confirmar si se ha guardado. Comprueba la
conexión y vuelve a cargar los datos", with "Reintentar" to reload, and never state that it failed or that it worked.
In that case the dialog closes and the message stays in the record, next to the action, which cannot be pressed until a
reload succeeds. This way nobody repeats a deletion or revocation that may already be done. A confirmed failure shows in
the dialog, which stays open.

**Filter**: it applies from 2 useful characters; with fewer, every client is shown.

**Focus**: below 1024 px, opening a record moves focus to its heading, and going back returns it to the client's entry.

## 6. Shared components (`ui.jsx`)

| Component | Props | Used by |
|-----------|-------|---------|
| `DialogoConfirmar` (new) | `titulo, children, confirmar, peligro, onConfirmar, onCancelar` | Logout, search, revoke, delete |

Focus starts on "Cancelar". Escape cancels.

## 7. Invariants

1. No change under `server/`, or to `src/lib/legal.js`, `src/lib/pdf.js`, `src/lib/store.js`, `SignaturePad.jsx`,
   `dogViews.js` or `genericViews.js`.
2. Existing routes and links keep working; the rule that blocks visits without a consent is untouched.
3. No new dependency and no new external request.
4. Search terms are not saved, logged or placed in addresses.
