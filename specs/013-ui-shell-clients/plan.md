# Implementation Plan: Dark Mode, Global Search, Collapsible Menu and Reorganized Clients Page

**Branch**: `013-ui-shell-clients` (work branch: `claude/busy-lewin-7fde8d`) | **Date**: 2026-12-19 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/013-ui-shell-clients/spec.md`

## Summary

Replace the long Clientes page with a client list beside one open record; add a client and pet search to the top bar, a
dark theme, and a side menu that collapses to icons. All of it is front-end work on data the app already loads. The dark
theme changes token values in one stylesheet, so most screens need no edits. No server, database, legal text or PDF
change, and no new dependency. Decisions and evidence are in [research.md](research.md).

## Technical Context

**Language/Version**: JavaScript (ES modules, JSX), Node 20 or later for tooling

**Primary Dependencies**: React 18.3, React Router 7 (hash routes), Tailwind CSS 4.3, Vite 6; nothing new

**Storage**: Two display preferences in the browser's `localStorage`; business data unchanged (PostgreSQL through the API)

**Testing**: `node --test` for the search rules; manual browser verification for the rest (constitution, Principle II)

**Target Platform**: Counter tablet (portrait and landscape), desktop and phone browsers

**Project Type**: Web application (React front end in `src/`, Express API in `server/`)

**Performance Goals**: Search results under 0.3 s with 200 clients; first load under 2 s; no flash of the wrong theme

**Constraints**: Bundle growth of 10 % at most; WCAG 2.1 AA in both themes; 44 × 44 px targets; 200 API requests per 15
minutes per shop, so no extra automatic requests

**Scale/Scope**: One shop, a few hundred clients; 11 pages themed, 1 rebuilt

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design.*

| Principle | Status | How |
|-----------|--------|-----|
| I. Code Quality | Pass | One search module and one dialog, each with several uses; `Clientes.jsx` is split by responsibility |
| II. Testing | Pass | `quickstart.md` covers every story plus the three form flows and the consent-blocking rule on the tablet |
| III. UX Consistency | Pass | Colours only in the token file; 44 px targets; one primary action; status in words |
| IV. Performance | Pass | No dependency; baseline recorded; in-memory search |
| V. Legal & Data Integrity | Pass | `legal.js` and `server/` untouched; export, deletion and revocation kept and retested |
| Security & Compliance: `localStorage` | Pass | Two display preferences without personal data, allowed since v1.1.1 |

**After design**: same result. The contract's invariants keep the legal, PDF and server files unchanged.

## Project Structure

### Documentation (this feature)

```text
specs/013-ui-shell-clients/
├── spec.md
├── plan.md              # This file
├── research.md          # Decisions R-01 to R-14
├── data-model.md        # Preferences, consent status, page state
├── contracts/
│   └── ui-contract.md   # Tokens, top bar, search, menu, Clientes
├── quickstart.md        # Validation guide
├── checklists/
│   └── requirements.md
└── tasks.md             # Created by /speckit-tasks
```

### Source Code (repository root)

```text
index.html                          # + script that sets the theme before the first paint
src/
├── index.css                       # + per-property tokens and dark values
├── App.jsx                         # Theme and search in the top bar, collapsible menu, optional client route,
│                                   #   unsaved-changes flag cleared on path change
├── lib/
│   ├── buscar.js                   # NEW: search rules (pure)
│   └── preferencias.js             # NEW: read and save preferences; useTema
├── components/
│   ├── BuscadorGlobal.jsx          # NEW
│   ├── FichaCliente.jsx            # NEW: the record of one client
│   ├── ui.jsx                      # + DialogoConfirmar; field border
│   ├── Icon.jsx                    # + search, theme and menu icons
│   ├── LogoutButton.jsx            # Uses DialogoConfirmar
│   └── PetSchematic.jsx            # Edited-zone outline, severity button text and size
└── pages/
    ├── Clientes.jsx                # Rebuilt: list, filters, selection
    ├── Login.jsx                   # Logo plate
    ├── ConsentimientoEditar.jsx    # Report unsaved changes
    ├── ConsentimientoConfirmar.jsx # Report unsaved changes, also for a draft just received
    ├── Consentimiento.jsx          # Report a draft just received
    ├── Ingreso.jsx                 # Report a draft just received
    └── VisitaIncidencias.jsx       # Report unsaved changes
tests/unit/
└── buscar.test.mjs                 # NEW: accents, punctuation, phone, several words, pet or client, short query
```

**Structure Decision**: Keep the current layout (`src/lib`, `src/components`, `src/pages`). Only the new files above are
added, and `server/` is not touched.

## Order of Work

1. **Base**: `DialogoConfirmar`, search rules with their test, icons.
2. **US1, Clientes (P1)**: optional route, list and filters, record, actions, states.
3. **US2, search (P1)**: top-bar search and the unsaved-changes fixes. Needs the route from step 2.
4. **US3, dark mode (P2)**: tokens, theme hook, script and button, then check every screen and fix what the tokens do not cover.
5. **US4, menu (P2)**: collapsed state, tooltips, content width.
6. **Release gate**, before every merge: sections 1 and 6 of `quickstart.md` in full, section 6 on the tablet, plus the
   section of the story being released.

Each story (steps 2 to 5) can be released by itself after passing step 6: the constitution asks for the three form flows
on the target device before every merge. Step 2 also needs the owner's approval of the new page (SC-009). Nothing of the
dark theme is added before step 4, so nobody sees a half-finished dark mode.

## Risks

| Risk | Response |
|------|----------|
| A class or style not covered by the tokens is unreadable in dark | Screen-by-screen check in `quickstart.md` section 4 |
| A Tailwind upgrade changes per-property tokens | Noted in R-01; repeat the dark check when upgrading |
| An action is lost in the Clientes rebuild | The eight actions of FR-005 are tested one by one |
| Clearing the unsaved-changes flag erases a valid warning | The reset runs before the new page opens (R-08); test the combined flow |
| Merging to `main` deploys to production automatically (spec 012) | Release gate in `tasks.md` Phase 7, in full before every merge |

## Complexity Tracking

No violations. The `localStorage` rule was clarified in constitution v1.1.1 (2026-12-19, approved by the owner) to allow
display preferences without personal data.
