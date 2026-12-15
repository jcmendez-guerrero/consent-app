# Research: Modern UI Redesign Based on the Stitch Design

**Feature**: 010-modern-ui-redesign | **Date**: 2026-12-15

Source read: Stitch project `8484333022148978254` ("MIGRATED COPY of Mundo Mascotix Design System", owner: the user)
through the Stitch MCP: the design-system manifest, the full HTML of "Portal de Inicio & Dashboard Operativo" and the
structure of "Historias Clínicas & Pacientes". The other screens (TPV, Recepción de Albaranes, Inventario) and the five
dark-mode variants were listed but not read in detail: they belong to modules this app does not have.

## R-01 What the Stitch project is

- **Decision**: Treat the Stitch project as a **design system plus reference screens**, not as a screen-by-screen
  mock-up of this app.
- **Rationale**: Stitch holds five desktop screens for a wider "Botica & Dermo-Spa Internal Ops" platform (point of
  sale, delivery-note scanning, operational dashboard, clinical records, inventory), each with a dark variant. None of
  them is a consent, intake or pickup form. What carries over is the shell, the tokens and the component patterns.
- **Alternatives considered**: Generating new Stitch screens for each app page first (extra design round-trip; not
  requested). Copying the Stitch screens' content (rejected by the spec: Stitch adds no features).

## R-02 Screen mapping

| App screen | Stitch reference | What is taken |
|------------|------------------|---------------|
| Shell (`src/App.jsx`) | Every screen | Fixed left sidebar (logo, grouped nav with icons, active item filled primary), slim top bar (title, user, logout) |
| Dashboard | Portal de Inicio & Dashboard | Greeting/action bar, 4-tile metric strip, white `rounded-xl` cards, list rows with status pills |
| Clientes (detail) | Historias Clínicas & Pacientes | Patient/tutor hero card, alert pills, tab strip, chronological timeline of visits |
| Clientes (list) | Dashboard "Pacientes en Turno" list | Avatar circle + name + muted detail + right-aligned pill |
| Consentimiento, Ingreso, Entrega, Editar, Confirmar, Incidencias | Historias Clínicas centre column + design-system component guidelines | Section cards, inputs, chips, primary/secondary buttons, sticky action bar |
| Entrega charges (`CargosVisita`) | TPV / Punto de Venta (listed only) | Summary/total card style only |
| Documentación (blank forms) | Dashboard list rows | List rows with download action |
| Login, FirmaRemota | Design-system tokens only | Centered card on `surface-ice`, no sidebar |

## R-03 Colour tokens

- **Decision**: Keep the existing `brand-*` scale in `src/index.css` and add Stitch's **semantic** tokens next to it:
  surface (`surface-ice` #F2F8F9 = brand-50, `surface-white`), text (`on-surface`, `on-surface-variant`, `outline`)
  and status pairs (`success`/`success-subtle`, `warning`/`warning-subtle`, `danger`/`danger-subtle`,
  `info`/`info-subtle`). Existing `sev-*` tokens stay.
- **Rationale**: Stitch's primary (`primary-container` #016581), background (#F2F8F9) and dark surface (#002028) are
  exactly the Coolors brand values, so the palette already agrees. Status colours are today written as Tailwind
  defaults (`red-*`, `emerald-*`) across pages; moving them to tokens satisfies Principle III (no ad-hoc colours).
- **Spec link**: FR-003 splits the two groups: brand colours come only from the Coolors palette (`brand-*`); status
  and text colours may use these Stitch semantic values. Both go through tokens.
- **Alternatives considered**: Importing Stitch's full Material 3 token set (~60 tokens; most unused). Rejected as
  unneeded.

## R-04 Typography

- **Decision**: Use Stitch's families: **Bricolage Grotesque** (600, 700) for headings and **Inter** (400, 500, 600,
  700) for body text. They are loaded with the same Google Fonts `<link>` in `index.html` that loads Montserrat today,
  which they replace. `--font-sans` becomes Inter, and a new `--font-display` token holds Bricolage Grotesque.
- **Rationale**: Decided by the owner on 2026-12-15. Replacing the Montserrat link keeps the same single third-party
  font request, so there's no new network dependency. Two families at these weights weigh roughly the same as the
  five Montserrat styles loaded today.
- **Alternatives considered**: Keeping Montserrat (the first plan draft; rejected by the owner). Self-hosting the font
  files (better for privacy, but out of scope: the app already loads Montserrat from the same CDN).
- **Out of scope**: generated PDFs keep their current fonts (R-09).

## R-05 Sizes for touch

- **Decision**: Use Stitch's hierarchy but not its dense desktop sizes. Minimums: body 15–16 px, labels 12 px,
  controls ≥ 44 px tall.
- **Rationale**: Stitch targets a 1280 px desktop (body 13 px, labels 10 px, 28–32 px buttons). Principle III and
  FR-007 require 44 × 44 px targets on the counter tablet.

## R-06 Icons

- **Decision**: One small `Icon` component with inline SVG paths for the ~20 Material Symbols the app uses
  (Apache-2.0).
- **Rationale**: Stitch uses the Material Symbols variable font from Google's CDN. The full font is several MB, far
  over the 10 % bundle budget (Principle IV). A hand-picked SVG set costs a few KB and needs no network request.
- **Alternatives considered**: CDN font with `icon_names` subset (extra third-party request on every load, breaks if
  the list drifts); an icon npm package (new dependency for a few icons).

## R-07 Responsive navigation

- **Decision**: Sidebar fixed at ≥ 1024 px (desktop, tablet landscape); below that, a top bar with a menu button that
  opens the same sidebar as a drawer. Nav items: Inicio, Consentimiento, Ingreso, Entrega, Clientes, Documentación;
  logout in the top bar.
- **Rationale**: A 256 px sidebar leaves only ~510 px of content on a portrait tablet (768 px). A drawer keeps every
  item one tap away (spec US1 scenario 2) without hiding items.
- **Alternatives considered**: Bottom tab bar on small screens (six items is crowded; the signature pad uses the
  bottom of the screen).

## R-08 Dark mode

- **Decision**: Out of scope. The Stitch dark variants and theme toggle are not built.
- **Rationale**: Spec assumption (light theme only).

## R-09 What must not change (PDF and data identity)

- **Decision**: The redesign touches only presentation files. `src/lib/**`, `server/**`,
  `src/components/dogViews.js` and `src/components/genericViews.js` are off-limits, and `SignaturePad` logic is not
  changed (only its frame).
- **Rationale**: `src/lib/pdf.js` imports `dogViews.js`, so changing it would change PDFs (SC-002). Legal text lives
  in `src/lib/legal.js` (Principle V).
- **Verification**: `git diff --stat main -- src/lib server src/components/dogViews.js src/components/genericViews.js`
  must be empty; plus the before/after flow comparison in `quickstart.md`.

## R-10 Order of work

- **Decision**: Tokens → shared components (`ui.jsx`, `Icon`) → shell → counter flows → lookup screens → signing
  page.
- **Rationale**: About 380 `className` uses across 11 pages; most visual change comes from the shared components and
  the shell, so pages then need small edits. Matches spec priorities (US1, US2 P1; US3 P2; US4 P3).

## R-11 Unsaved-changes warning

- **Finding**: `DirtyContext` is read only by `LogoutButton`; nav links do not consult it today.
- **Decision**: Keep the current behaviour (warning on logout). The new nav does not add a guard.
- **Rationale**: The spec asks that the existing warning keep working, not that it be extended.

## R-12 Scope corrections from `/speckit-analyze`

- **Decision**: Restyle only what each page does today:
  - Clientes has **no search** (checked in `src/pages/Clientes.jsx`); the redesign does not add one. Pets are shown
    as tabs (Stitch clinical-records tab strip).
  - Documentación only **generates the three blank paper forms** (`pdfBlankConsentimiento`, `pdfBlankIngreso`,
    `pdfBlankEntrega`); there is no upload. Consent PDF uploads live in Clientes.
  - Dashboard keeps one primary action (new consent); intake and pickup shortcuts are secondary.
  - Ingreso, Entrega and VisitaIncidencias have their own loading/error blocks and get the shared state component
    too (FR-010).
- **Rationale**: The spec forbids adding features through the redesign; the first spec draft described two features
  that do not exist.
