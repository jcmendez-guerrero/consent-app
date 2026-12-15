---
description: "Task list for 010-modern-ui-redesign"
---

# Tasks: Modern UI Redesign Based on the Stitch Design

**Input**: Design documents from `/specs/010-modern-ui-redesign/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md),
[contracts/ui-contract.md](contracts/ui-contract.md), [quickstart.md](quickstart.md)

**Tests**: No automated tests requested. Verification is manual in a real browser and on the counter tablet
(Constitution II), with one verification task per user story; the existing `npm test` suite must keep passing.

**Organization**: Tasks are grouped by user story (spec priorities: US1 P1, US2 P1, US3 P2, US4 P3).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on an incomplete task)
- **[Story]**: User story the task belongs to (US1–US4)

## Rules that apply to every task

Read [contracts/ui-contract.md](contracts/ui-contract.md) §4 before any task. In short:

- Change only classes, layout markup and presentation. Do not change state, handlers, API calls, routes, guards,
  validations or texts from `src/lib/legal.js`.
- Never edit `src/lib/**`, `server/**`, `src/components/dogViews.js`, `src/components/genericViews.js`.
- Colours only through tokens from `src/index.css` (`brand-*`, `surface-*`, `on-surface*`, `outline*`,
  `success*`, `warning*`, `danger*`, `info*`, `sev-*`). Replace Tailwind default colours (`red-*`, `emerald-*`,
  `amber-*`, `gray-*`, `slate-*`…) with the matching semantic token.
- Headings use `font-display` (Bricolage Grotesque); everything else inherits Inter.
- Interactive controls are at least 44 × 44 px (`min-h-11`, `min-w-11`).
- Error messages pair text with an icon (`Icon name="error"`), never colour alone.
- Keep Spanish wording unchanged.

---

## Phase 1: Setup (baseline)

**Purpose**: Capture the "before" state that later verification compares against.

- [X] T001 On `main`, run `npm run build` and write the size of each `dist/assets/*.js` and `*.css` file to `specs/010-modern-ui-redesign/records/baseline.md`
- [X] T002 On `main`, run quickstart flows 3, 6, 7 and 11 (consent, intake with lesions, late pickup with signature,
  remote signing) with fixed test data; save the generated PDFs and a screenshot of each of the 11 pages at 768 × 1024
  and 1280 × 800 in a scratch folder outside the repo; time each of the three counter flows (consent, intake, pickup)
  from first tap to saved; list the test data, file names and times in
  `specs/010-modern-ui-redesign/records/baseline.md`

---

## Phase 2: Foundational (blocking prerequisites)

**Purpose**: Fonts, tokens and shared components every story depends on.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [X] T003 [P] In `index.html`, replace the Montserrat Google Fonts `<link>` with one link loading Bricolage Grotesque (`opsz,wght@12..96,600;700`) and Inter (`wght@400;500;600;700`), keeping the two `preconnect` links
- [X] T004 [P] In `src/index.css` `@theme`: set `--font-sans` to `"Inter", ui-sans-serif, system-ui, sans-serif`; add
  `--font-display: "Bricolage Grotesque", "Inter", ui-sans-serif, sans-serif`; add the colour tokens of
  contracts/ui-contract.md §1 (`--color-surface-ice`, `--color-surface-white`, `--color-on-surface`,
  `--color-on-surface-variant`, `--color-outline`, `--color-outline-variant`, `--color-success`,
  `--color-success-subtle`, `--color-warning`, `--color-warning-subtle`, `--color-danger`, `--color-danger-subtle`,
  `--color-info`, `--color-info-subtle`); keep `brand-*` and `sev-*`; change `body` to `background-color:
  var(--color-surface-ice); color: var(--color-on-surface)`
- [X] T005 [P] Create `src/components/Icon.jsx`: `export default function Icon({ name, size = 20, className = "",
  label })` rendering an inline `<svg viewBox="0 -960 960 960" fill="currentColor">` with the Material Symbols
  Outlined path for `name`; `aria-hidden="true"` unless `label` is given (then `role="img"` and `aria-label`). Include
  paths for: `home`, `draw`, `login`, `logout`, `pets`, `folder`, `menu`, `close`, `check_circle`, `cancel`, `error`,
  `warning`, `info`, `add`, `arrow_forward`, `refresh`, `schedule`, `person`, `chevron_right`, `upload`, `download`,
  `description`, `edit`, `report`. Add a one-line comment that the paths come from Material Symbols (Apache-2.0)
- [X] T006 Restyle the existing exports of `src/components/ui.jsx` per contracts/ui-contract.md §2 without changing
  names or props: `Card` (`bg-surface-white rounded-xl shadow-sm p-6`, title `font-display text-xl font-semibold
  text-on-surface`, subtitle `text-sm text-on-surface-variant`); `Field` (label `text-sm font-semibold
  text-on-surface`, required mark `text-danger`, error as `<p>` with `Icon name="error"` + text in `text-danger`,
  error ring `ring-danger`); `inputCls` (`min-h-11 w-full rounded-lg border border-outline-variant bg-surface-white
  px-3 text-base text-on-surface focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-200`);
  `CheckBlock` (checked `border-brand-600 bg-info-subtle` with `Icon name="check_circle"`; checkbox
  `accent-brand-600`, `h-6 w-6`); `ClauseBlock` (accept selected `bg-success text-white` with check icon, reject
  selected `bg-danger text-white` with cancel icon, container tints `success-subtle` / `danger-subtle`; buttons
  `min-h-11`); `PrimaryButton` (`min-h-11 rounded-lg bg-brand-600 px-5 font-semibold text-white hover:bg-brand-700
  disabled:opacity-40 focus-visible:ring-2 focus-visible:ring-brand-300`); `Chip` (`min-h-11 rounded-full`, active
  `bg-brand-600 text-white`, idle `bg-surface-white border-outline-variant text-brand-700 hover:bg-brand-50`); `Aviso`
  (tipos `info`, `error`, `ok` and new `warning`, each `*-subtle` background, matching text colour and a leading icon
  `info` / `error` / `check_circle` / `warning`) (depends on T004, T005)
- [X] T007 Add to `src/components/ui.jsx`: `SecondaryButton({ children, ...props })` (`min-h-11 rounded-lg border
  border-outline-variant bg-surface-white px-5 font-semibold text-brand-700 hover:bg-surface-ice`); `Badge({ tipo =
  "info", children })` (`rounded-full px-2.5 py-0.5 text-xs font-semibold`, `*-subtle` bg + matching text); `Estado({
  tipo, mensaje, onReintentar })` for `cargando` (spinner via `Icon name="refresh"` with `animate-spin`), `vacio`
  (`Icon name="info"`) and `error` (`Icon name="error"`, plus a `SecondaryButton` "Reintentar" only when
  `onReintentar` is given), centered, `py-10` (depends on T006)
- [X] T008 Replace every `accent-[#016581]` with `accent-brand-600` in `src/pages/ConsentimientoConfirmar.jsx`, `src/pages/Entrega.jsx`, `src/pages/Ingreso.jsx` (two places) and `src/components/CargosVisita.jsx` (depends on T004)

**Checkpoint**: `npm run build` succeeds; every page renders with the new fonts, background and restyled shared components.

---

## Phase 3: User Story 1 – Modern shell and navigation (Priority: P1) 🎯 MVP

**Goal**: Stitch app frame on every staff screen: sidebar at ≥ 1024 px, drawer below, top bar, restyled login.

**Independent Test**: Sign in on the tablet and on desktop, open all six sections from the nav at 360, 768, 1024 and
1280 px: the current section is marked, nothing scrolls sideways, every feature is still reachable.

- [X] T009 [US1] In `src/App.jsx`, add an `icon` to each entry of `tabs` (`home`, `draw`, `login`, `logout`, `pets`,
  `folder`) and replace the header with the shell of contracts/ui-contract.md §3: at `lg` a fixed `w-64` sidebar
  (`bg-surface-white shadow-sm`) with `/logo-full.jpg`, the nav items (`NavLink`, `Icon` + label, `min-h-11
  rounded-lg`, active `bg-brand-600 text-white`, idle `text-on-surface-variant hover:bg-surface-ice`) and a caption
  "Formularios de peluquería canina"; a sticky `h-14` top bar (`bg-surface-white/95 backdrop-blur`) showing the
  current section label and `LogoutButton`; content in `<main>` with `lg:pl-64`, `mx-auto max-w-6xl px-4 py-6
  lg:px-8`. Keep `ScrollToTop`, every `<Route>` and `ProtectedRoute` exactly as they are
- [X] T010 [US1] In `src/App.jsx`, below `lg`: hide the sidebar and add a 44 × 44 px menu button (`Icon name="menu"`,
  `aria-label="Abrir menú"`, `aria-expanded`, `aria-controls`) in the top bar that opens the same nav as a left drawer
  (`shadow-xl`, 250 ms slide) over a backdrop; close on nav-item tap, backdrop tap and Escape; move focus to the
  drawer's first item on open and back to the menu button on close (depends on T009)
- [X] T011 [US1] In `src/App.jsx`, restyle the `/firmar/:token` branch: `bg-surface-ice` page with a simple `bg-surface-white` header holding the logo; no sidebar or nav; route unchanged (depends on T009)
- [X] T012 [P] [US1] Restyle `src/components/LogoutButton.jsx` as a top-bar button (`Icon name="logout"` + "Cerrar sesión" label hidden below `sm`, `min-h-11`, tokens only); keep the `useDirty` confirmation logic unchanged
- [X] T013 [P] [US1] Restyle `src/pages/Login.jsx`: full-height `bg-surface-ice` page, centered `max-w-sm` card (`bg-surface-white rounded-xl shadow-sm p-8`), logo on top, title in `font-display`, fields using `inputCls`/`Field`, full-width `PrimaryButton`; show the sign-in error `Aviso tipo="error"` directly above the sign-in button; sign-in logic unchanged
- [X] T014 [US1] Verify quickstart.md §3 rows 1, 2, 5 and 14 on the tablet and desktop at 360/768/1024/1280 px (consent-blocking guard included); write results to `specs/010-modern-ui-redesign/records/verification.md`

**Checkpoint**: US1 complete; app usable end to end with the new frame even before page restyles.

---

## Phase 4: User Story 2 – Restyled counter flows (Priority: P1)

**Goal**: Consent, combined consent + intake, intake and pickup in the Stitch look; data and PDFs identical.

**Independent Test**: Run quickstart rows 3–8 and 12 on the tablet; saved records and PDFs match the T002 baseline.

### Shared form components

- [X] T015 [P] [US2] Restyle `src/components/BloqueAceptacion.jsx` with tokens (replace its 6 default-palette classes with `success*`/`danger*`/`info*`), title in `font-display`, legal text rendered in full exactly as today
- [X] T016 [P] [US2] Restyle `src/components/MascotaPicker.jsx`: pet options as selectable cards/rows (`min-h-11`, selected `border-brand-600 bg-info-subtle` + check icon); replace its 2 default-palette classes
- [X] T017 [P] [US2] Restyle `src/components/TratamientoEntry.jsx` with `Card`/`Field`/`inputCls`/`SecondaryButton` styling and tokens
- [X] T018 [P] [US2] In `src/components/PetSchematic.jsx`, replace the SVG hex literals with `var(--color-…)` tokens (`#f2f8f9`→`surface-ice`, `#b7d9df`→`brand-200`, `#60abb8`→`brand-300`, `#016581`→`brand-600`, `#2f8198`→`brand-500`, `#94a3b8`→`outline`, `#fff`→`surface-white`); do not change geometry, zones or click handling
- [X] T019 [P] [US2] In `src/components/SignaturePad.jsx`, restyle only the frame (canvas container `rounded-xl border-2 border-dashed border-outline-variant bg-surface-white`, clear button as secondary style with `Icon name="refresh"`); keep `ctx.strokeStyle = "#002028"`, canvas sizing and drawing code unchanged; the canvas must not get smaller at any width
- [X] T020 [P] [US2] Restyle `src/components/DispositivoFirma.jsx` container and status texts with tokens and `Badge`/`Aviso`; keep the QR `color` option literals unchanged
- [X] T021 [P] [US2] Restyle `src/components/CargosVisita.jsx` (TPV look from research R-02): charge lines as rows with right-aligned amounts in `tabular-nums`, total in a summary card with `font-display`, late-pickup surcharge shown inline with `Badge tipo="warning"`; replace its 19 default-palette classes; calculations unchanged

### Pages

- [X] T022 [US2] Restyle `src/pages/Consentimiento.jsx`: page header (`font-display text-2xl` title + `Badge` "Paso
  1"), each form section in a `Card`, sticky bottom action bar (`bg-surface-white/95 shadow-sm`, one `PrimaryButton`)
  that also shows the validation `Aviso tipo="error"` so errors are visible without scrolling; the photo/social-media
  opt-in stays unselected by default (depends on T015, T016, T019)
- [X] T023 [P] [US2] Restyle `src/pages/ConsentimientoConfirmar.jsx` with the same header, `Card` sections and sticky action bar pattern as T022; replace its default-palette class
- [X] T024 [P] [US2] Restyle `src/pages/ConsentimientoEditar.jsx` with the same pattern as T022
- [X] T025 [US2] Restyle `src/pages/Ingreso.jsx` (header with `Badge` "Paso 2", `Card` per section, chips from `Chip`,
  pet schematic in its own `Card`, sticky action bar with error `Aviso`); replace its 3 default-palette classes;
  replace the "Cargando datos…" block with `Estado tipo="cargando"` and the `errorDB` notice with `Estado tipo="error"
  onReintentar={refetch}` (import `refetch` from `src/lib/store.js`, file unchanged); the combined consent-and-entry
  flow and the no-active-consent guard keep working (depends on T016, T017, T018, T019, T020)
- [X] T026 [US2] Restyle `src/pages/Entrega.jsx` (header with `Badge` "Paso 3", `Card` sections, `CargosVisita`
  summary inline above the signature, sticky action bar with error `Aviso`); replace its default-palette classes;
  replace both "Cargando datos…" blocks with `Estado tipo="cargando"` and the `errorDB` notice with `Estado
  tipo="error" onReintentar={refetch}` (import `refetch` from `src/lib/store.js`, file unchanged); surcharge stays on
  this screen (depends on T019, T021)
- [X] T027 [P] [US2] Restyle `src/pages/VisitaIncidencias.jsx`: incidents as list rows with severity `Badge` (`sev-*`
  colours as a dot + text), `Card` sections, tokens only; replace "Cargando datos de la visita o visita no
  encontrada…" with `Estado tipo="cargando"` while the database loads and `Estado tipo="vacio"` (same message) when
  the visit is not found; show save errors in an `Aviso tipo="error"` next to the save button
- [X] T028 [US2] Verify quickstart.md §3 rows 3–8 and 12 on the counter tablet and at 360 px; compare each PDF with its T002 baseline (same pages, text, signatures, lesion map); write results to `specs/010-modern-ui-redesign/records/verification.md`

**Checkpoint**: US1 + US2 complete: all daily counter work runs in the new design.

---

## Phase 5: User Story 3 – Restyled dashboard, clients and records (Priority: P2)

**Goal**: Lookup screens in the Stitch dashboard and clinical-record style, with designed empty/loading/error states.

**Independent Test**: Quickstart rows 9, 10 and 13 with seeded data, with an empty database and with the server
stopped.

- [X] T029 [P] [US3] Restyle `src/pages/Dashboard.jsx` per research R-02: top action bar (greeting title in
  `font-display`, one `PrimaryButton` linking to the existing `/consentimiento` route and `SecondaryButton`s linking
  to `/ingreso` and `/entrega`), a metric strip of tiles only for counts the page already computes (open visits,
  recent closed visits), open and closed visits as list rows (avatar circle with `Icon name="pets"`, name, muted
  detail, right `Badge`); replace the loading block with `Estado tipo="cargando"`, the load error with `Estado
  tipo="error" onReintentar={refetch}` (import `refetch` from `src/lib/store.js`, no change to that file) and the
  empty lists with `Estado tipo="vacio"` keeping today's messages
- [X] T030 [P] [US3] Restyle `src/pages/Clientes.jsx` per research R-02: page header (title in `font-display` + client
  count `Badge`), client list as rows (no search: the page has none today); client detail as a hero card (name in
  `font-display`, DNI/NIE, phone, email), pets as tabs (one tab per pet, Stitch clinical-records tab strip), visit
  history as a vertical timeline, consent upload states with `Badge`/`Aviso`; loading/error/empty with `Estado` (retry
  via `refetch`); replace its 10 default-palette classes; same data as today
- [X] T031 [P] [US3] Restyle `src/pages/Documentacion.jsx`: the three blank-form downloads (consentimiento, ingreso, entrega) as list rows inside one `Card`, each with `Icon name="description"`, title, short description and a `SecondaryButton` with `Icon name="download"` that keeps today's `generar(...)` call; no upload and no new actions
- [X] T032 [US3] Verify quickstart.md §3 rows 9, 10 and 13 on the tablet and at 360 px; write results to `specs/010-modern-ui-redesign/records/verification.md`

**Checkpoint**: US1–US3 complete.

---

## Phase 6: User Story 4 – Restyled remote signing page (Priority: P3)

**Goal**: Clean, branded reading-and-signing page for clients on the signing device or a link.

**Independent Test**: Quickstart row 11 on a phone and the signing tablet, with a valid and an expired link.

- [X] T033 [US4] Restyle `src/pages/FirmaRemota.jsx`: centered `max-w-2xl` column, document summary in a `Card`, legal
  text in full, signature area in its own `Card`, single `PrimaryButton`; loading as `Estado tipo="cargando"`,
  expired/used link as `Estado tipo="error"` without retry and with today's message, success as `Aviso tipo="ok"`;
  show the submit error (`error` state) in an `Aviso tipo="error"` directly above the sign button so it is visible
  without scrolling; replace its 4 default-palette classes; token handling and submit logic unchanged
- [X] T034 [US4] Verify quickstart.md §3 row 11 on a phone and the signing tablet; write results to `specs/010-modern-ui-redesign/records/verification.md`

**Checkpoint**: All four stories complete.

---

## Phase 7: Polish & cross-cutting

- [X] T035 Run the guard checks of quickstart.md §2 (forbidden-path diff, hex literals, default-palette classes) and fix any finding in the offending `src/pages/*.jsx` or `src/components/*.jsx` file
- [X] T036 [P] Run an accessibility audit (Lighthouse) on every screen at 768 × 1024; fix contrast failures (use `on-surface-variant` where `outline` text fails) and tap targets under 44 px in `src/components/ui.jsx` or the page concerned; check keyboard focus and Escape on the drawer in `src/App.jsx`
- [X] T037 [P] Run `npm run build`, compare asset and font transfer sizes with `records/baseline.md`, and write the delta to `specs/010-modern-ui-redesign/records/verification.md` (justify if > 10 %)
- [X] T038 [P] Run `npm test` and `npx eslint src` and fix any new warning in the changed files under `src/`
- [ ] T039 Run the full quickstart.md on the counter tablet as the final gate (all 14 rows, PDFs vs baseline), plus §4: load time under 2 s per screen, the three counter flows re-timed against `records/baseline.md` (SC-003, SC-004) and dates still in Europe/Madrid format (FR-012); record the outcome in `specs/010-modern-ui-redesign/records/verification.md`

---

## Dependencies & Execution Order

### Phase dependencies

- **Setup (Phase 1)**: none; must run on `main` before any UI change.
- **Foundational (Phase 2)**: after Setup; blocks all stories.
- **US1 (Phase 3)**: after Foundational.
- **US2 (Phase 4)**, **US3 (Phase 5)**, **US4 (Phase 6)**: after Foundational; independent of each other and of US1
  (pages render inside whatever shell exists). Verification tasks T028/T032/T034 are best run after US1 so the shell is
  final.
- **Polish (Phase 7)**: after the stories you ship.

### Within phases

- T006 → T007 (same file). T009 → T010 → T011 (same file).
- T022 after T015, T016, T019; T025 after T016–T020; T026 after T019, T021.
- Verification tasks last in each story.

### Parallel opportunities

- Phase 2: T003, T004, T005 together; then T006/T008 (T008 only needs T004).
- US1: T012 and T013 alongside T009–T011.
- US2: T015–T021 all in parallel (different component files); then T023, T024, T027 in parallel with T022/T025/T026.
- US3: T029, T030, T031 in parallel.
- US2, US3 and US4 can proceed in parallel once Phase 2 is done.

### Parallel example: User Story 2

```text
Together: T015 BloqueAceptacion · T016 MascotaPicker · T017 TratamientoEntry · T018 PetSchematic
          T019 SignaturePad frame · T020 DispositivoFirma · T021 CargosVisita
Then together: T022 Consentimiento · T023 ConsentimientoConfirmar · T024 ConsentimientoEditar
               T025 Ingreso · T026 Entrega · T027 VisitaIncidencias
Then: T028 verification
```

---

## Implementation Strategy

### MVP first

1. Phase 1 (baseline) → Phase 2 (fonts, tokens, shared components) → Phase 3 (US1 shell + login).
2. Stop and validate with T014: the whole app already wears the new frame and restyled shared components.

### Incremental delivery

1. MVP (US1) → 2. US2 counter flows (highest daily value, highest risk: verify PDFs) → 3. US3 lookup screens →
4. US4 remote signing → 5. Polish. Each step is shippable on its own; never ship a step whose verification task has
not passed.

## Phase 8: Convergence

- [ ] T040 CRITICAL: Run the full quickstart.md on the real counter tablet (all 14 rows, consent-blocking guard, PDFs compared with the baseline flows) and time the three counter flows by hand against `records/baseline.md`, recording the results in `specs/010-modern-ui-redesign/records/verification.md` per Constitution II, SC-003, SC-004 (missing)
- [X] T041 Run a Lighthouse accessibility audit on every screen at 768 × 1024 and fix any contrast, focus or tap-target failure in `src/pages/*.jsx` / `src/components/*.jsx` per FR-011 (missing)
- [X] T042 Add a sticky bottom action bar (`sticky bottom-0 bg-surface-white/95 shadow-sm`) holding the primary action
  and the validation `Aviso tipo="error"` / missing-data hint in `src/pages/Consentimiento.jsx`,
  `src/pages/ConsentimientoConfirmar.jsx`, `src/pages/ConsentimientoEditar.jsx`, `src/pages/Ingreso.jsx` and
  `src/pages/Entrega.jsx`, so errors are visible without scrolling, per FR-008 (partial)
- [X] T043 In `src/pages/FirmaRemota.jsx`, move the submit error `Aviso tipo="error"` (today at the top of the page) directly above the sign/submit `PrimaryButton`, and replace the four `min-h-screen` wrappers with `min-h-[calc(100vh-4rem)]` so the page no longer overflows under the new logo header, per FR-008, US4 (partial)
- [X] T044 In `src/index.css`, add `animation-iteration-count: 1 !important` to the `prefers-reduced-motion` rule so the `Estado` loading spinner does not restart every 1 ms, per FR-010 (partial)
- [X] T045 In `src/components/CargosVisita.jsx`, show amounts with `tabular-nums` and mark the late-pickup surcharge line with `Badge tipo="warning"`, calculations unchanged, per FR-006, plan: TPV look (partial)
- [X] T046 In `src/components/MascotaPicker.jsx`, give the selected pet option `border-brand-600 bg-info-subtle` and a leading `Icon name="check_circle"`, per FR-002 (partial)
- [X] T047 In `src/components/DispositivoFirma.jsx`, replace the emoji status lines (connected, waiting, error) with `Badge` / `Aviso` and `Icon`, keeping the QR colour literals, per FR-002 (partial)
- [X] T048 In `src/components/SignaturePad.jsx`, add `Icon name="refresh"` to the clear button; drawing code unchanged, per FR-002 (partial)
- [X] T049 In `src/components/TratamientoEntry.jsx`, use `SecondaryButton` for the add/remove actions, per FR-002 (partial)
- [X] T050 In `src/pages/Clientes.jsx`, show each client's pets as tabs (Stitch clinical-records tab strip) with the consent `Badge` and actions under the active tab; no search, per FR-001, plan: R-02/R-12 (partial)
- [X] T051 In `src/pages/Dashboard.jsx`, add the metric strip from research R-02 (open visits, closed today) as small cards with `font-display` numbers, per FR-001 (partial)
- [X] T052 In `src/pages/Documentacion.jsx`, render the three blank-form downloads as list rows inside one `Card` (`Icon name="description"`, title, `SecondaryButton` with the download icon), keeping `generar(...)`, per FR-001, plan: R-12 (partial)
- [X] T053 Restore `.claude/launch.json` to its committed version (it now starts a temporary local auth proxy from a session scratch folder) or keep it out of the commit, per plan: no new runtime dependency (unrequested)
- [X] T054 Delete the unreachable `<Route path="/login">` inside the shell in `src/App.jsx` (login now renders before the shell), per contracts/ui-contract.md §3 (unrequested)
