# Research: Dark Mode, Global Search, Collapsible Menu and Reorganized Clients Page

**Feature**: 013-ui-shell-clients | **Date**: 2026-12-19

Sources: Stitch project `8484333022148978254` (text, structure and dark palette of "Historias Clínicas & Pacientes
(Dark Mode)", text and structure of the dark dashboard; no visual comparison yet), the `ui-ux-pro-max` guidelines, and
the current code. "Verified" below means it was run or read in the code on this date.

## R-01 Dark theme through token values, not `dark:` classes

- **Decision**: Set `data-tema="oscuro"` on `<html>` and override token values for it in `src/index.css`. Where one
  token is used both as a background and as text, add Tailwind's per-property tokens: `--text-color-*` and
  `--border-color-*`. The dark theme changes those and leaves the background value alone.
- **Rationale**: `brand-600` is both the button background (white text on it) and the link colour, so one dark value
  cannot serve both. The same holds for `danger`, `success` and `on-surface` (also the dialog backdrop). Verified by
  compiling a sample with Tailwind 4.3.2: `text-brand-600` uses `--text-color-brand-600` and `bg-brand-600` keeps
  `--color-brand-600`. About 400 class uses in the pages need no edit.
- **Caution**: this resolution is in Tailwind's code (seen in `dist/lib.js`) but is little documented. A Tailwind
  upgrade must repeat the dark-mode check in `quickstart.md`.
- **Alternatives considered**: `dark:` variants on every class (hundreds of edits, easy to miss one); renaming classes
  to separate text and background tokens (same number of edits).

## R-02 Dark palette

- **Decision**: Use the values in the Stitch dark screen; the table is in `contracts/ui-contract.md` section 1.
- **Rationale**: Computed contrast: main text 13.8:1 and secondary text 7.6:1 on cards; link 7.7:1; success, warning,
  danger and info text 5.8:1 to 8.5:1 on their subtle backgrounds; white on button colours 5.5:1 or more.
- **Exception**: Stitch's dark border (`#13424F`) is only 1.5:1 on cards. It is fine for dividers but not for the edge
  of a text field (WCAG 1.4.11 asks 3:1). Fields use `outline` instead. The light theme has the same weakness
  (`#BFC8CD` on white), so `inputCls` uses `outline` in both themes.
- **Focus ring**: today's ring (`brand-300`) is only 2.62:1 on white and 2.44:1 on the page background; 3:1 is needed. In
  light it becomes `brand-500` (4.45:1 on white) through `--ring-color-brand-300`; in dark `brand-300` stays (6.05:1 on
  cards). Verified by compiling a sample with Tailwind 4.3.2: only rings change, not borders or text.

## R-03 Choosing, remembering and applying the theme

- **Decision**: A short inline script in `index.html`, before the styles, sets `data-tema` from the saved choice or the
  device setting. One hook, `useTema`, used in `App`, changes it afterwards. `color-scheme` is set with it, so native
  controls and scrollbars match.
- **Rationale**: Setting it after React starts would flash the wrong theme. The server sends no content security policy
  (verified in `server/index.js`), so an inline script works. If a policy is added later, this script needs a hash.
- **Remote signing page**: for `/firmar/…` (as a path or after `#`) both the script and the hook force the light theme.

## R-04 Signatures, QR codes and PDFs

- **Finding**: `SignaturePad` is used only by `FirmaRemota` (verified), which is always light. The PDF code draws its
  own SVG with fixed colours and does not read the page (verified in `src/lib/pdf.js`). FR-018 needs no change to
  signature or PDF code.
- **QR codes**: both are images with their own white background, so they stay scannable.
- **Body diagram**: `PetSchematic` uses `--color-*` variables and follows the theme. Two fixes are needed: the zone being
  edited uses `brand-600` as its outline (invisible on dark), and the selected severity button puts white text on
  yellow, orange or red (1.59, 2.23 and 3.48:1, below AA in both themes) and is under 44 px tall. `brand-900` text gives
  10.7, 7.62 and 4.88:1 and does not change with the theme.

## R-05 Where preferences are stored

- **Decision**: `localStorage` keys `dermospa.tema` and `dermospa.menu`, read and written through one small module that
  tolerates blocked storage.
- **Constitution note**: allowed since v1.1.1, which permits display preferences without personal data. The earlier
  wording, taken literally, forbade them.
- **Alternatives considered**: a column per staff user (server work, and wrong for a shared tablet); a cookie (sent with
  every request for no benefit); not remembering (fails FR-016 and FR-020).

## R-06 Search rules

- **Decision**: One pure module, `src/lib/buscar.js`, used by the top-bar search and the Clientes filter, over the data
  already loaded by `useDB()`.
  - Text is compared in lower case, without accents, spaces or punctuation.
  - A field matches if it contains the whole query, or if every word of the query is found in some field.
  - A pet appears as its own result when at least one word matches the pet's name or microchip.
  - Fewer than 2 useful characters gives no results in the top bar, and leaves the Clientes list unfiltered.
  - A query starting with "+34" or "0034" is also tried without it, as many phones are stored without a prefix.
  - The top bar shows at most 20 results and asks to refine the search when there are more.
- **Rationale**: A few hundred records filter instantly in memory, with no request, delay or dependency. No search term
  leaves the device (FR-013).
- **Left as is**: `MascotaPicker` (intake and pickup) keeps its own simpler filter, since those flows are out of scope.

## R-07 Search control

- **Decision**: An accessible combobox (input, list and active option) in `src/components/BuscadorGlobal.jsx`. Shortcut
  Ctrl+K or ⌘K. Below 768 px it is an icon button that opens the field across the top bar. It is shown only when a user
  is signed in, so the sign-in page makes no data requests.
- **Alternatives considered**: a native `<datalist>` (cannot show pet, owner and consent status, or tell clients from
  pets); a component library (new dependency).

## R-08 Unsaved changes

- **Findings**: `DirtyContext` is never cleared when staff leave a form through the menu, so the flag stays on and search
  would ask about a form that is no longer open. Also, `ConsentimientoEditar`, `ConsentimientoConfirmar` and the forms
  in `VisitaIncidencias` never set it.
- **Decision**: Clear the flag when the page path changes, and make those three pages set it on input. The two
  consent pages clear it after saving; `VisitaIncidencias` does not (see below). The logout warning becomes correct for them too.
- **Drafts handed over** (found while writing the tasks): `Consentimiento` and `Ingreso` clear the flag and then pass the
  unsaved data to the next page in the router state. The page that receives a draft must set the flag on opening;
  otherwise leaving through search would lose everything typed before, without asking.
- **Several forms in one page**: `VisitaIncidencias` keeps the flag until staff leave the page, even after saving one of
  its forms. Clearing it could lose text in another form without asking; an extra question is the lesser harm.
- **Redirect timers**: `ConsentimientoConfirmar` changes page on a timer after saving. The timers must be cancelled when
  the page closes, or they would replace a record just opened through search.
- **Slow saves** (found in review): a save that ends after staff have left its page must neither change page nor clear the
  flag, which by then belong to another form. Pages check `usePaginaAbierta` first. `Entrega` is keyed by path, so each
  visit gets its own page and nothing typed for one pet reaches the next.
- **Order check**: the path-change reset must run before the new page sets its flag. Effects of siblings run in order, so
  the reset goes in `ScrollToTop`, which is rendered before `<Routes>`.
- **Found while building**: the fields for adding a treatment in `Ingreso` and the treatment form in `Entrega` did not set
  the flag either; both do now. The reset is a layout effect, so it runs before anyone can type in the new page.

## R-09 Confirmation dialog

- **Decision**: Extract the logout dialog into a shared `DialogoConfirmar` in `ui.jsx`, built on the native `<dialog>`
  element, and use it for logout, leaving through search, revoking and deleting.
- **Rationale**: Four uses of the same thing. The native element keeps focus inside and closes on Escape without extra
  code; today's dialog does not keep focus inside. It replaces `window.confirm` and the inline delete question.

## R-10 Clientes layout

- **Decision**: List beside record from 1024 px; one or the other below. One route with an optional part,
  `/clientes/:clienteId?`, and `?mascota=<id>` for the pet.
- **Rationale**: One route keeps the page mounted, so the filter and list position survive a selection and the back
  button. Links to `/clientes` elsewhere keep working. IDs are generated codes (`cli_…`, verified in
  `server/lib/id.js`), so addresses hold no personal data.
- **Scroll**: from 1024 px the list has its own scroll area. Below that, the page remembers the scroll position when a
  client is opened and restores it on return, because `ScrollToTop` resets it on every path change.
- **Pets**: tabs only when there is more than one, as today.

## R-11 Treatment history stays on demand

- **Decision**: Keep the "Ver historial" button, remember what was loaded for each pet, and show an error with retry.
- **Rationale**: The server allows 200 requests per 15 minutes per network address (verified in `rateLimiter.js`), shared
  by all devices in the shop. Loading history for every record opened would use that up.
- **Bug fixed**: today a failed load is stored as an empty list and shown as "Sin tratamientos registrados" (FR-004 and
  edge cases).

## R-12 Collapsed menu

- **Decision**: 256 px expanded, 64 px collapsed, without animating the width. Labels stay in the page for screen readers
  and appear as a tooltip on hover and keyboard focus. The content limit goes from 1152 px to 1280 px.
- **Rationale**: Collapsing frees 192 px, but with today's limit a 1280 px screen would gain only 128 px, below SC-008.
  With the new limit the full 192 px is gained on screens from 1024 to 1280 px. On wider screens the content is already
  near its readable maximum, so the gain is smaller; SC-008 was narrowed to say so.

## R-13 Logo

- **Decision**: In dark mode the JPG logo sits on a small white rounded plate, as in Stitch. Collapsed, the menu shows
  `favicon.png` on the same plate.
- **Rationale**: The logo file has a white background and no transparent version is in the repository. A deliberate plate
  with padding avoids the look of a stray white box.

## R-14 Size and dependencies

- **Decision**: No new dependency.
- **Baseline** (measured on this branch before any change): main JS 828.41 kB (258.70 kB gzip), CSS 35.25 kB (7.05 kB
  gzip). The 10 % budget applies to both totals together.
- **Before any change**: tests (25), ESLint and build pass. `npm audit` already reports one critical alert in the
  installed `vite` (development server only, GHSA-p4f5-76q4-ffq7); it is not part of this feature.
