# Quickstart: Validating Dark Mode, Search, Menu and Clientes

**Feature**: 013-ui-shell-clients | **Date**: 2026-12-19

Expected behaviour in detail: [contracts/ui-contract.md](contracts/ui-contract.md).

## Prerequisites

- `npm install`, the API running with a local database (see `README.md`), and test data: 50 or more clients (200 for
  SC-001 and SC-002), one with several pets, one without pets, two with the same name, and consents that are active,
  rejected, revoked and on paper. **Use invented data only, never a copy of production.**
- The counter tablet, or a browser at 360, 768, 1024 and 1280 px.

## 1. Automatic checks

```bash
npm test
```

```bash
npx eslint .
```

```bash
npm run build
```

Expected: all pass. JS and CSS grow no more than 10 % over the baseline in [research.md](research.md) R-14.

```bash
git diff --stat main -- server src/lib/legal.js src/lib/pdf.js src/lib/store.js src/components/SignaturePad.jsx src/components/dogViews.js src/components/genericViews.js
```

Expected: no output.

## 2. Clientes (US1)

| # | Do | Expect |
|---|----|--------|
| 1 | Open Clientes at 1280 px | Compact list, "Selecciona un cliente", no action buttons in the list |
| 2 | Filter by name, DNI/NIE, phone, email, pet, microchip, and "Sin consentimiento" | Right clients and count each time |
| 3 | Scroll the list, open a client, then use the browser's back button | Filter and position kept; also at 768 px |
| 4 | Reload on an open record; open an address with an unknown id | Same record; "not found" message with the list |
| 5 | Switch pets while the history of the first is loading | Nothing from the first appears under the second |
| 6 | View pets with active, paper, rejected, revoked and no consent | Status in words; "Firmar" is primary when not active |
| 7 | The eight actions: sign, download, edit, upload paper, revoke, view history, export, delete | All work; revoke and delete name who is affected; cancel changes nothing |
| 8 | Let a revoke and a delete reach the server but block the reload that follows (browser tools, block `GET /api/clientes`) | Dialog closes; never says that it failed; asks to reload, and the action is blocked until then; after reloading, the real result is shown |
| 9 | Stop the server and repeat history, upload, revoke and delete | Error next to each action; never "Sin tratamientos" |

**SC-009**: the owner reviewed the new Clientes page and accepted it on 2026-12-20.

## 3. Search (US2)

| # | Do | Expect |
|---|----|--------|
| 1 | From each section, search by each field, with and without accents and with a partial phone | Client or pet found and opened |
| 2 | Use only the keyboard: shortcut, arrows, Enter, Escape | Works; focus always visible |
| 3 | Type in each form (new consent, confirm, edit, intake, pickup, incidents), then choose a result and cancel | Asked first; everything kept |
| 4 | Type in a form, leave through the menu, then search | Not asked |
| 5 | Search for something that does not exist; search with the server stopped | "Sin resultados" with link; error with retry |
| 6 | Look at the field with a mouse and on a touch device | Shortcut hint shown; hidden on touch |
| 7 | Search a phone with and without "+34" | Found both ways |
| 8 | Save on the confirm page and open a result at once | The record stays open |
| 9 | Choose "Registrar nuevo cliente" with that form already open | Search closes; form unchanged |
| 10 | Open every screen at 360 px | Top bar fits, no horizontal scrolling |
| 11 | Watch the address bar, network and storage while typing | No search terms anywhere |

## 4. Dark mode (US3)

| # | Do | Expect |
|---|----|--------|
| 1 | Remove the saved choice and change the device setting | App follows it |
| 2 | Choose a theme, reload 10 times | Same theme, no flash |
| 3 | Switch theme in the middle of a form | Nothing typed is lost |
| 4 | Visit every screen and dialog in dark, including sign-in, errors and the body diagram | All readable; logo on its plate |
| 5 | With the app in dark, open a signing link, sign, and generate the PDFs | Page is light; signature and PDFs match those made in light |
| 6 | Run the accessibility check on every screen in both themes, and move through each with the keyboard | No contrast or touch-size failures; focus ring clearly visible |
| 7 | Block site data in the browser, then change theme and menu | Both work until the page is reloaded; no error |

## 5. Side menu (US4)

| # | Do | Expect |
|---|----|--------|
| 1 | Collapse at 1024 and 1280 px | Content gains 192 px; current section still marked |
| 2 | Go through the icons with mouse and keyboard | Name appears for each |
| 3 | Reload, then narrow the window below 1024 px | Still collapsed; drawer shows full labels |

## 6. Regression (constitution)

Run on the counter tablet: new consent, combined consent and intake, intake for a pet without a consent (must be blocked),
pickup more than 60 minutes late (surcharge shown on the same screen), remote signing, and logout with unsaved changes.
Time one search and one record opening with 200 clients for SC-001, SC-002 and SC-003, and the first load with an empty
cache (under 2 s). Before the top-bar search is released, time SC-001 from the Clientes list.

This section and section 1 are repeated in full before every merge to `main`.
