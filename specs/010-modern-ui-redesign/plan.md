# Implementation Plan: Modern UI Redesign Based on the Stitch Design

**Branch**: `010-modern-ui-redesign` | **Date**: 2026-12-15 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/010-modern-ui-redesign/spec.md`

## Summary

Restyle every screen of the consent app to the look of the user's Stitch project 8484333022148978254 ("Mundo
Mascotix Design System"): a fixed left sidebar with icon navigation and a slim top bar, an ice-blue page background,
white `rounded-xl` cards, a metric strip on the dashboard, a patient hero card with timeline on client detail, and
semantic status pills, with Stitch's typefaces (Bricolage Grotesque headings, Inter body). Stitch's palette already
matches the Coolors brand colours, so the work is: swap the font link in `index.html`, add Stitch's semantic and font
tokens to `src/index.css`, restyle the shared components in `src/components/ui.jsx` (same props), add a small
inline-SVG `Icon` component, rebuild the shell in `src/App.jsx`, then adjust each page. No data, server, PDF or legal
change ([research.md](research.md) R-09).

## Technical Context

**Language/Version**: JavaScript (ES modules), React 18.3, Node 20+ for the build

**Primary Dependencies**: React Router 7, Tailwind CSS 4 (`@tailwindcss/vite`), Vite 6. No new dependency
([research.md](research.md) R-06)

**Storage**: N/A (unchanged; PostgreSQL and Blob Storage untouched)

**Testing**: Manual browser verification per Constitution II ([quickstart.md](quickstart.md)); existing
`tests/unit/*.test.mjs` must still pass; guard greps for forbidden paths and hex literals

**Target Platform**: Counter tablet (768 × 1024 portrait / landscape) first, desktop browsers, phone (≥ 360 px) for
remote signing

**Project Type**: Web application (React SPA served by Express from `dist/`)

**Performance Goals**: Screens interactive < 2 s on the counter tablet; 60 fps signature drawing; bundle growth ≤ 10 %

**Constraints**: Brand palette via tokens only; 44 × 44 px touch targets; WCAG 2.1 AA contrast; light theme only; no
change to `src/lib/**`, `server/**`, `dogViews.js`, `genericViews.js`

**Scale/Scope**: 11 pages (~5,100 lines), 10 components, ~380 `className` uses; 1 shell

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Status |
|-----------|-------|--------|
| I. Code Quality | Shared components keep names/props; only 4 small additions (`SecondaryButton`, `Badge`, `Estado`, `Icon`), each used on several screens; old styles removed, not left commented | PASS |
| I. `LEGAL_VERSION` | `src/lib/legal.js` not touched (contract invariant 1) | PASS (N/A) |
| II. Testing | All three form flows + combined flow + signing exercised end to end on the tablet and at 360 px; consent-blocking guard re-verified after the shell/routing change; flow times compared with a baseline ([quickstart.md](quickstart.md) §3–§4) | PASS |
| III. UX Consistency | Palette through `@theme` tokens only, hex literals removed from components; 44 px targets; one primary action per form screen; errors with icon + text next to the primary button on every form, login and signing screen; Europe/Madrid dates unchanged; surcharge inline on Entrega; photo opt-in unselected | PASS |
| IV. Performance | No icon font; SVG icons only; Montserrat's 5 styles replaced by Bricolage Grotesque (2 weights) + Inter (4 weights) from the same CDN; bundle and font transfer measured in the PR | PASS |
| V. Legal & Data Integrity | No change to data, guards, legal text, PDFs; verified by path guard + before/after PDF comparison | PASS |
| Security & Compliance | No new third-party host: the existing Google Fonts link changes families only; Stitch's icon font and Tailwind CDN not adopted | PASS |

Post-design re-check (after Phase 1): unchanged — all PASS. No entries in Complexity Tracking.

## Project Structure

### Documentation (this feature)

```text
specs/010-modern-ui-redesign/
├── spec.md
├── plan.md              # This file
├── research.md          # Phase 0: Stitch analysis and decisions R-01…R-12
├── data-model.md        # Phase 1: no data change
├── quickstart.md        # Phase 1: validation guide
├── contracts/
│   └── ui-contract.md   # Phase 1: tokens, shared components, shell, invariants
├── checklists/
│   └── requirements.md
└── tasks.md             # Phase 2 (/speckit-tasks)
```

### Source Code (repository root)

```text
index.html                    # font link: Montserrat → Bricolage Grotesque + Inter
src/
├── index.css                 # + semantic tokens (surface, text, status), --font-sans Inter, --font-display Bricolage
├── App.jsx                   # new shell: sidebar ≥1024 px, drawer below, top bar
├── components/
│   ├── ui.jsx                # restyled Card/Field/inputs/blocks/buttons/Chip/Aviso; + SecondaryButton, Badge, Estado
│   ├── Icon.jsx              # NEW: inline SVG Material Symbols subset
│   ├── LogoutButton.jsx      # restyle only (dirty warning unchanged)
│   ├── BloqueAceptacion.jsx, CargosVisita.jsx, MascotaPicker.jsx,
│   ├── TratamientoEntry.jsx, PetSchematic.jsx      # restyle only
│   ├── SignaturePad.jsx, DispositivoFirma.jsx      # frame only, logic unchanged
│   └── dogViews.js, genericViews.js                # NOT TOUCHED (used by PDFs)
└── pages/                    # all 11 pages: layout + classes only
    ├── Login.jsx, Dashboard.jsx, Clientes.jsx, Documentacion.jsx
    ├── Consentimiento.jsx, ConsentimientoConfirmar.jsx, ConsentimientoEditar.jsx
    ├── Ingreso.jsx, Entrega.jsx, VisitaIncidencias.jsx
    └── FirmaRemota.jsx

src/lib/**, server/**         # NOT TOUCHED
```

**Structure Decision**: Existing single SPA under `src/`, served by `server/`. The feature lives entirely in `src/`
presentation files; no new folders except one new component file.

## Phases for `/speckit-tasks`

1. **Baseline**: capture "before" PDFs and screenshots of every screen on `main` ([quickstart.md](quickstart.md)).
2. **Foundation**: font link in `index.html`; tokens in `index.css`; `Icon.jsx`; restyle `ui.jsx` and add `SecondaryButton`, `Badge`, `Estado`.
3. **US1 – Shell & Login** (P1): `App.jsx` sidebar/drawer/top bar, `LogoutButton`, `Login.jsx`.
4. **US2 – Counter flows** (P1): Consentimiento (+Confirmar, Editar), Ingreso, Entrega (+`CargosVisita`),
   VisitaIncidencias, `BloqueAceptacion`, `MascotaPicker`, `TratamientoEntry`, signature frames.
5. **US3 – Lookup screens** (P2): Dashboard (metric strip, lists, one primary action), Clientes (list + hero card,
   pet tabs, visit timeline; no search), Documentación (three blank-form downloads; no upload); empty/loading/error
   states ([research.md](research.md) R-12).
6. **US4 – Remote signing** (P3): FirmaRemota valid/expired states.
7. **Polish**: hex-literal and forbidden-path guards, accessibility audit, bundle delta, full quickstart run.

## Decisions log

- 2026-12-15: typefaces follow Stitch (Bricolage Grotesque + Inter) instead of Montserrat, by owner decision
  ([research.md](research.md) R-04). PDFs keep their fonts.
- 2026-12-15 (after `/speckit-analyze`): FR-003 separates brand colours (Coolors) from Stitch semantic status/text
  colours; scope corrected to what pages do today: no client search, Documentación is blank-form downloads only
  ([research.md](research.md) R-12). Constitution Check re-run: all PASS.

## Complexity Tracking

No constitution violations to justify.
