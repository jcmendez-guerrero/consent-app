# Tasks: Dark Mode, Global Search, Collapsible Menu and Reorganized Clients Page

**Input**: Design documents from `specs/013-ui-shell-clients/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md),
[contracts/ui-contract.md](contracts/ui-contract.md), [quickstart.md](quickstart.md)

**Tests**: One automated test file, for the search rules (asked for in plan.md). Everything else is verified by hand
with
`quickstart.md`, as the constitution requires (Principle II).

**Organization**: By user story, in priority order. "Contract" below means `contracts/ui-contract.md`.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: US1 Clientes, US2 search, US3 dark mode, US4 side menu

**Rules for every task**: interface text in Spanish; colours only from tokens, no `dark:` classes; touch targets of at
least 44 × 44 px with a visible keyboard focus; no new dependency; no change to the files in contract section 7.

---

## Phase 1: Setup

**Purpose**: A known good starting point and data to test with

- [X] T001 Run `npm install`, `npm test`, `npx eslint .` and `npm run build` before any change. Confirm the sizes match
  the baseline in `specs/013-ui-shell-clients/research.md` R-14, and write any failure that already exists there
- [X] T002 [P] Load the invented test data listed under Prerequisites in `specs/013-ui-shell-clients/quickstart.md` into
  the local database only (200 clients; one with several pets, one without pets, two with the same name; consents
  active, on paper, rejected and revoked). Keep any loading script in the scratch folder, not in the repository. Never
  use production data

---

## Phase 2: Foundational

**Purpose**: Shared pieces used by more than one story

**⚠️ CRITICAL**: US1 and US2 need this phase. US3 needs only T003; US4 also needs T028 and T034 from US3

- [X] T003 [P] In `src/components/Icon.jsx`, add the Material Symbols Outlined paths (same 24 px, `0 -960 960 960`
  format) `search`, `dark_mode`, `light_mode`, `left_panel_close`, `left_panel_open` and `arrow_back`
- [X] T004 [P] Write `tests/unit/buscar.test.mjs` with `node:test`, importing `../../src/lib/buscar.js`. Cases: accents
  and capitals ("mendez" finds "Méndez"); ID and phone stored with spaces, dashes or prefix, found by digits; several
  words in different fields (pet name plus owner surname); pet result only when a word matches the pet's name or
  microchip; email and microchip; fewer than 2 useful characters gives nothing; punctuation only gives nothing; missing
  (`null`) fields do not fail; a phone typed with "+34" or "0034" finds one stored without it; `filtrarClientes` with
  fewer than 2 useful characters returns every client. Run it and see it fail
- [X] T005 Create `src/lib/buscar.js`, pure and without imports, following research R-06: `normalizar(texto)`,
  `coincide(consulta, campos)`, `buscar(db, consulta)` returning every result as `{ tipo, cliente, mascota }`
  (data-model.md "Search result"), and `filtrarClientes(db, consulta)` returning clients whose own or pets' fields
  match; with fewer than 2 useful characters it returns all clients. `npm test` passes (depends on T004)
- [X] T006 [P] In `src/components/ui.jsx`, add
  `DialogoConfirmar({ titulo, children, confirmar, peligro, onConfirmar, onCancelar })` on the native `<dialog>` opened
  with `showModal()`: title linked by `aria-labelledby`, focus starts on "Cancelar", Escape (`cancel` event) calls
  `onCancelar`, `backdrop:bg-on-surface/40`. While `onConfirmar` is pending both buttons are disabled and Escape is
  ignored; if it rejects, the message shows inside the dialog as `Aviso tipo="error"` and the dialog stays open
- [X] T007 In `src/components/LogoutButton.jsx`, replace `ConfirmLogoutDialog` with `DialogoConfirmar`, keeping the same
  texts (depends on T006)

**Checkpoint**: `npm test` passes; logout with unsaved changes asks as before and keeps focus inside the dialog

---

## Phase 3: User Story 1 - Organized Clients Page (Priority: P1) 🎯 MVP

**Goal**: A compact client list beside one open record, with every action of today's page in its place

**Independent Test**: With at least 50 clients, find one, read its consent status, and run every action from the record

### Implementation for User Story 1

- [X] T008 [US1] In `src/App.jsx`, change the route `/clientes` to `/clientes/:clienteId?` (one route, so the page stays
  mounted between records). Links to `/clientes` in other pages stay as they are
- [X] T009 [US1] Create `src/components/FichaCliente.jsx` with the read-only record:
  `estadoConsentimiento(db, mascotaId)` exported with the four statuses, order and texts of data-model.md, using
  `consentimientoVigente` and `ultimoConsentimiento` from `src/lib/store.js`; client name as heading with DNI/NIE and
  `tel:` / `mailto:` links; pet tabs when there is more than one, with arrow keys, `role="tab"`, `aria-selected` and
  `aria-controls`; pet summary skipping empty fields; consent card with status in words, paper or digital, and photo
  authorization; visits newest first. Short messages for no pets and no visits (contract section 5, items 1 to 5)
- [X] T010 [US1] In `src/components/FichaCliente.jsx`, add the consent actions: "Firmar consentimiento" to
  `/consentimiento?cliente=<id>&mascota=<id>` as the only primary action when there is no active consent; with one,
  "Descargar PDF" (move `regenerarPDF` from `src/pages/Clientes.jsx`), "Editar", "Subir en papel" (same file types,
  "Papel digitalizado" and "Subida completada" notes kept) and, set apart, "Revocar" with a `DialogoConfirmar` naming
  the pet and saying a new consent is needed before the next visit. Each shows progress, cannot be pressed twice, and
  shows its error next to it. Upload states live in `src/pages/Clientes.jsx` by consent id. If revoking fails, apply
  "Uncertain result" of contract section 5: its check runs inside `onConfirmar`, and when the result cannot be confirmed
  the dialog closes and the message shows next to the action (depends on T009)
- [X] T011 [US1] In `src/components/FichaCliente.jsx`, add the treatment history behind "Ver historial": loaded with
  `fetchTratamientos`, kept by pet id in the state of `src/pages/Clientes.jsx` and passed down, never inside the record,
  with loading, empty, and error with "Reintentar" as separate states, so a failed load never shows "Sin tratamientos
  registrados" (research R-11) (depends on T009)
- [X] T012 [US1] In `src/components/FichaCliente.jsx`, add the "Datos y privacidad" section, set apart at the end:
  "Exportar datos" (same file as today) and "Eliminar cliente" with a `DialogoConfirmar` naming the client and saying
  that all their data, pets, consents and visits are deleted and cannot be recovered. Errors next to the action; if
  deleting fails, apply "Uncertain result" of contract section 5 in the same way as T010, so that a client already
  deleted is never reported as not deleted. A callback tells the page when the client was deleted (depends on T009)
- [X] T013 [US1] Rebuild `src/pages/Clientes.jsx` as the list: heading with the total; filter field with a visible
  label, using `filtrarClientes`; "Sin consentimiento" `Chip` with `aria-pressed`; result count in a `role="status"`;
  alphabetical entries as links with name, phone (or DNI/NIE), pet names or "Sin mascotas", "Falta consentimiento"
  badge, and `aria-current="true"` on the open one. No action buttons in the list (contract section 5, "List") (depends
  on T005, T008)
- [X] T014 [US1] In `src/pages/Clientes.jsx`, show `FichaCliente` for `clienteId`, with the pet from `?mascota=` (first
  pet if missing or not of this client) and pet changes replacing the address instead of adding history. Two columns
  from 1024 px, with the list in its own scroll area; below that, list or record. Keep loaded histories and upload
  states in the page by pet or consent id, so a late answer never shows under another pet (data-model.md "Page state")
  (depends on T009 to T013)
- [X] T015 [US1] In `src/pages/Clientes.jsx`, below 1024 px add "← Volver a la lista", move focus to the record heading
  on opening and to the client's entry on return, and restore the list's scroll position, which `ScrollToTop` in
  `src/App.jsx` resets on every path change; it must also work with the browser's back button (depends on T014)
- [X] T016 [US1] In `src/pages/Clientes.jsx`, add the page states of contract section 5: "Selecciona un cliente"; no
  clients yet, linking to `/consentimiento`; no matches with "Quitar filtros"; client not found, with the list; loading
  only when there is no data yet; error with retry. After a deletion go to `/clientes`, replacing the address, with a
  message confirming it and no other client opened (depends on T014)
- [X] T017 [US1] Verify US1 with section 2 of `specs/013-ui-shell-clients/quickstart.md`, at 360, 768, 1024 and 1280 px,
  and tick the eight actions of FR-005 one by one. Compare with the Stitch light screen "Historias Clínicas &
  Pacientes". Fix what fails
- [X] T018 [US1] Show the owner the Clientes page next to the Stitch reference and record the answer for SC-009 in
  `specs/013-ui-shell-clients/quickstart.md`. It must be accepted before US1 is merged, because merging to `main`
  deploys to production (spec 012)

**Checkpoint**: US1 works by itself. Release it after the release gate in Phase 7

---

## Phase 4: User Story 2 - Find Anyone from Any Screen (Priority: P1)

**Goal**: Search clients and pets from the top bar of every staff screen without losing unsaved work

**Independent Test**: From each section, find a known client by each field and open the record

### Implementation for User Story 2

- [X] T019 [US2] In `src/App.jsx`, clear the unsaved-changes flag when the path changes, inside `ScrollToTop`. It must
  stay rendered before `<Routes>`, so that its effect runs before those of the page that opens and does not erase a flag
  set by that page (T020)
- [X] T020 [P] [US2] In `src/pages/ConsentimientoConfirmar.jsx`, `src/pages/Consentimiento.jsx` and
  `src/pages/Ingreso.jsx`, set the flag on opening when the page receives a draft in the router state (`draft`,
  `borrador`, `consentimientoPendiente`): that data is not saved anywhere, and today the flag is cleared just before it
  is handed over. In `ConsentimientoConfirmar.jsx`, clear it once the registration is saved, and keep its three redirect
  timers (two in `redirigirTras`, one after the normal save) in a ref and cancel them when the page closes, so that they
  do not pull staff away from a record opened through search (depends on T019 to be tested)
- [X] T021 [P] [US2] In `src/pages/ConsentimientoEditar.jsx`, set the flag in every handler that changes an answer,
  authorization or condition, and clear it as soon as `actualizarConsentimiento` succeeds
- [X] T022 [P] [US2] In `src/pages/VisitaIncidencias.jsx`, set the flag when any field inside `CargosVisita` changes
  (`onChange` on a wrapper). Do not clear it after saving: the page has several small forms, and saving one must not
  drop the warning for another. It is cleared on leaving the page (T019); an unnecessary question is accepted (research
  R-08). `src/components/CargosVisita.jsx` needs no change
- [X] T023 [P] [US2] Create `src/components/BuscadorGlobal.jsx` as a combobox (`role="combobox"`, `aria-expanded`,
  `aria-controls`, `aria-activedescendant`, options with `role="option"`) over `buscar(useDB(), texto)`: label "Buscar
  clientes y mascotas", at most 20 options with a "Afina la búsqueda" note when there are more, icon plus name, then
  phone and DNI/NIE for a client or breed and owner for a pet, number of results announced, the shortcut hint inside the
  field ("⌘K" on Apple devices, "Ctrl K" elsewhere; hidden on touch devices), and all the keyboard events of contract
  section 3. Ctrl+K and ⌘K do nothing while a dialog is open (`dialog[open], [aria-modal="true"]`) (depends on T003,
  T005)
- [X] T024 [US2] In `src/components/BuscadorGlobal.jsx`, go to `/clientes/<id>` or `/clientes/<id>?mascota=<id>` on
  choosing, then clear the field and close the list. With unsaved changes, ask first with `DialogoConfirmar` "¿Salir sin
  guardar?"; cancelling keeps the form and the search text. "Registrar nuevo cliente" uses the same check, except when
  `/consentimiento` is already open: then it only closes the search and leaves the form as it is (depends on T006, T023)
- [X] T025 [US2] In `src/components/BuscadorGlobal.jsx`, add the states "Cargando datos…", error with "Reintentar"
  (`refetch`) and "Sin resultados" with the link "Registrar nuevo cliente"; loading and error never show as "Sin
  resultados". Below 768 px show an icon button that opens the field across the bar, with a close button (depends on
  T023)
- [X] T026 [US2] In `src/App.jsx`, place `BuscadorGlobal` in the top bar of `Shell` between the section title and
  `LogoutButton`, only when `useAuth()` has a user, so that nothing is requested before sign-in (depends on T023)
- [X] T027 [US2] Verify US2 with section 3 of `specs/013-ui-shell-clients/quickstart.md`, and also: hand a draft from
  "Consentimiento" to the confirm page and to the combined intake, search without typing anything there, and check that
  it asks first; save on the confirm page, open a result at once, and check that it stays open; and check the top bar at
  360 px on every screen, without horizontal scrolling. Fix what fails

**Checkpoint**: US1 and US2 work together. Release after the release gate in Phase 7

---

## Phase 5: User Story 3 - Dark Mode (Priority: P2)

**Goal**: A light and dark theme, remembered on the device, on every staff screen

**Independent Test**: Use every screen in dark, reload, then sign and generate a PDF and compare with light

### Implementation for User Story 3

- [X] T028 [US3] Create `src/lib/preferencias.js`: `leerPreferencia(clave)` and `guardarPreferencia(clave, valor)` that
  tolerate blocked storage, and the hook `useTema()` returning the theme in effect and a function to switch it. Keys,
  values and order of precedence as in data-model.md: `/firmar/…` is always light, then the saved choice, then the
  device setting, followed live while there is no choice. It sets or removes `data-tema="oscuro"` on `<html>`
- [X] T029 [P] [US3] In `src/index.css`, add the per-property tokens (`--text-color-*`, `--border-color-*`) and the
  `[data-tema="oscuro"]` block with the values and rules of contract section 1, including `color-scheme`, the `body`
  text colour, selected borders and rings, and the focus-ring gap colour. Also set `--ring-color-brand-300` to
  `brand-500` in light and to `brand-300` in dark (research R-02). That focus ring is the only change to the light theme
  here
- [X] T030 [US3] In `index.html`, add before the styles a short inline script that applies the same precedence as T028
  before the first paint, treating both `/firmar/…` and `#/firmar/…` as light, inside a `try` so that blocked storage
  does no harm (depends on T028, T029)
- [X] T031 [US3] In `src/App.jsx`, call `useTema` at the top of `App`, before the early returns, so that it also covers
  sign-in and the signing page, and add the theme button to the top bar between search and sign out, named "Activar modo
  oscuro" or "Activar modo claro". Check the bar at 360 px, without horizontal scrolling (depends on T003, T028)
- [X] T032 [P] [US3] In `src/components/ui.jsx`, use `outline` instead of `outline-variant` as the border of `inputCls`
  (research R-02), and do the same in the fields that do not use `inputCls`, such as the `textarea` in
  `src/components/PetSchematic.jsx`
- [X] T033 [US3] In `src/components/PetSchematic.jsx`, outline the zone being edited with a token that is visible in
  both themes, and give the selected severity button `brand-900` text on all three colours (yellow, orange and red), not
  `on-surface`, which turns light in dark mode; all of them at least 44 px of height and `aria-pressed` (depends on
  T032, same file)
- [X] T034 [US3] Put the logo on a white rounded plate with padding in dark mode, in `Marca` of `src/App.jsx` and in
  `src/pages/Login.jsx`, through one class in `src/index.css` whose white does not change with the theme (research R-13)
  (depends on T029, T031)
- [X] T035 [US3] Open every page in `src/pages/` and every dialog in dark, with its empty, loading and error states,
  beside the Stitch dark screens, and correct what is unreadable, in `src/index.css` whenever possible. Check the
  dialogs of `src/components/DispositivoFirma.jsx` and `src/pages/ConsentimientoConfirmar.jsx`, the QR codes, and
  translucent colours such as `border-danger/30` (depends on T029 to T034)
- [X] T036 [US3] Verify US3 with section 4 of `specs/013-ui-shell-clients/quickstart.md`, including the signature and
  the PDFs made in both themes and an accessibility check of every screen in both themes. Fix what fails

**Checkpoint**: Dark mode is complete on every screen. Release after the release gate in Phase 7

---

## Phase 6: User Story 4 - Collapsible Side Menu (Priority: P2)

**Goal**: A side menu that shrinks to icons from 1024 px and stays that way on the device

**Independent Test**: Collapse, visit every section, reload, expand

### Implementation for User Story 4

- [X] T037 [US4] In `src/App.jsx`, add the collapsed state to `Shell`, read and saved with `src/lib/preferencias.js`
  (`dermospa.menu`), and a button at the top of the fixed menu named "Colapsar menú" / "Expandir menú" with
  `aria-expanded` and `aria-controls`. Menu `w-64` or `w-16`, content `lg:pl-64` or `lg:pl-16`, without animating the
  width, and the limit of `main` from `max-w-6xl` to `max-w-7xl` (research R-12) (depends on T003, T028)
- [X] T038 [US4] In `src/App.jsx`, give `Nav` and `Marca` a collapsed form for the fixed menu only: 44 × 44 px links,
  current section filled, the label kept for screen readers and shown as a tooltip on hover and keyboard focus without
  being cut off by the menu, and `favicon.png` on the plate of T034 as logo. The drawer below 1024 px always shows full
  labels (depends on T037; plate from T034)
- [X] T039 [US4] Verify US4 with section 5 of `specs/013-ui-shell-clients/quickstart.md`, and check that the wider
  content limit does not harm any page at 1280 px and above. Fix what fails

**Checkpoint**: All four stories work. Release after the release gate in Phase 7

---

## Phase 7: Polish & Release Gate

**⚠️ RELEASE GATE**: T041, T042 and T043 are repeated in full before every merge to `main`, also when only one story is
released: the constitution requires the three form flows on the target device each time, and merging deploys to
production. Tick them after the last release

- [X] T040 [P] Update `README.md`: replace the outdated line that says data is kept in `localStorage` with what is kept
  there now (theme and menu state), and mention the search and its shortcut
- [ ] T041 Run the automatic checks of section 1 of `specs/013-ui-shell-clients/quickstart.md`: tests, lint, build, size
  within 10 % of the baseline, and no difference in the protected files
- [ ] T042 Run section 6 of `specs/013-ui-shell-clients/quickstart.md` on the counter tablet: the form flows, the block
  on visits without a consent, the surcharge, remote signing, logout, the first load under 2 s, and the times for SC-001
  to SC-003 (before US2 is released, SC-001 is timed from the Clientes list)
- [ ] T043 For each pull request, write in its description: the result of each constitution gate and of the compliance
  review; the size change if it is over 10 %; and, in the first one, the amendment v1.1.1 of
  `.specify/memory/constitution.md`, naming the section (Security & Compliance, `localStorage`), the reason and the
  impact (none on data, forms, size or legal text)

---

## Dependencies & Execution Order

```text
Phase 1 ─> Phase 2 ─> US1 (MVP) ─> US2 ─┐
               └────> US3 ─> US4 ────────┴─> Phase 7
```

- **US1**: needs Phase 2 only.
- **US2**: needs the client address from T008 and the record from T014.
- **US3**: needs only the icons (T003). Its screen check (T035) must be repeated for any page of US1 or US2 finished
  later.
- **US4**: needs `preferencias.js` (T028) and the logo plate (T034) from US3. To release it before US3, do T028 first
  and leave the plate out.
- `src/App.jsx` is changed by T008, T019, T026, T031, T034, T037 and T038: never two of them at once.

### Parallel Opportunities

- Phase 1 and 2: T002 beside T001; then T003, T004 and T006 together; T005 after T004.
- US1: the list (T013) beside the record (T009 to T012), which are in different files.
- US2: T020, T021 and T022 together, also beside T023 to T025.
- US3: T028, T029 and T032 together.
- With two people, US3 can run beside US1 and US2, taking turns on `src/App.jsx`.

### Parallel Example: User Story 2

```text
Together: T020 drafts handed over · T021 ConsentimientoEditar · T022 VisitaIncidencias · T023 BuscadorGlobal
Then:     T024 ─> T025 (same file) ─> T026 ─> T027
```

---

## Implementation Strategy

1. **MVP**: Phases 1 and 2, then US1. Stop and validate with T017: the page the owner called disordered is fixed.
2. **Next**: US2, then US3, then US4. Each can be released after its verification task and the release gate pass.
3. **Before each release**: the whole release gate (T041, T042, T043). For US1, also the owner's approval (T018).

## Requirement Coverage

| Requirements | Tasks |
|--------------|-------|
| FR-001 to FR-008, SC-004, SC-009 | T006, T008 to T017, T018 |
| FR-009 to FR-014 | T004, T005, T019 to T027 |
| FR-015 to FR-019 | T028 to T036 |
| FR-020, FR-021 | T037 to T039 |
| FR-022 to FR-024 | T017, T027, T032, T033, T036, T039, T041, T042 |
| SC-001 to SC-003 | T042 |
| SC-005 to SC-007 | T030, T036, T039 |
| SC-008 | T037, T039 |
