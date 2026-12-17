# Quickstart: Validating the Modern UI Redesign

**Feature**: 010-modern-ui-redesign | **Date**: 2026-12-15

## Prerequisites

- Dependencies installed (`npm install`) and a working local `.env` (see `.env.example`).
- A baseline: before the first UI change, on `main`, run each flow in section 3 once and keep the generated PDFs and
  record IDs in a scratch folder (outside the repo). These are the "before" references.
- Counter tablet (or browser device emulation at 768 × 1024 and 1024 × 768) and a desktop browser.

## 1. Build and run

```bash
npm run build
```

```bash
npm run dev
```

Record the size of `dist/assets/*.js` and `*.css` from the build output and compare with `main` (budget: +10 %).

## 2. Guard checks (no behaviour change)

```bash
git diff --stat main -- src/lib server src/components/dogViews.js src/components/genericViews.js
```

Expected: no output.

```bash
grep -rnE "#[0-9a-fA-F]{3,6}\b" src/pages src/components | grep -v "src/components/dogViews.js\|src/components/genericViews.js"
```

Expected: only the two allowed literals, `strokeStyle` in `SignaturePad.jsx` and the QR `color` in
`DispositivoFirma.jsx` ([ui-contract.md](contracts/ui-contract.md) invariant 7).

```bash
grep -rnE "\b(bg|text|border|ring|from|to|fill|stroke|accent)-(red|emerald|green|amber|yellow|orange|gray|slate|zinc|neutral|blue|sky)-[0-9]{2,3}" src/pages src/components
```

Expected: no matches (Tailwind default palette replaced by tokens).

## 3. End-to-end flows (counter tablet, then desktop)

| # | Flow | Expected |
|---|------|----------|
| 1 | Sign in | New login card; lands on Dashboard inside the new shell |
| 2 | Navigate to each of the six sections (sidebar at ≥ 1024 px, drawer below) | Active item marked; no horizontal scroll at 360, 768, 1024, 1280 px |
| 3 | New consent for a new client, accept clauses, leave photo opt-in untouched, sign | Opt-in shown unselected; record saved; PDF matches baseline content |
| 4 | Combined consent + intake | Visit saved only with the consent, as before |
| 5 | Open intake for a pet without active consent | Blocked/redirected exactly as before |
| 6 | Intake with lesions marked on the pet schematic | PDF lesion map identical to baseline |
| 7 | Pickup > 60 min late, with delivery signature | Surcharge shown inline on Entrega; PDF matches baseline |
| 8 | Visit incidents | Saved as before |
| 9 | Clientes: open the client list, open a client with several pets/visits | Hero card, tabs, timeline; same data as before |
| 10 | Documentación | Same three blank forms; each downloads as before |
| 11 | Remote signing link: valid, then expired | Valid: signs and completes; expired: designed message |
| 12 | Submit a form with a required field empty | Error visible without scrolling, with icon + text |
| 13 | Dashboard/Clientes with an empty database, and with the server stopped | Empty state; then error state with "Reintentar" |
| 14 | Logout with unsaved changes in Consentimiento | Existing warning still shown |

For 3, 6 and 7 compare the "after" PDF with the baseline PDF of the same input: same pages, same text, same
signatures and lesion map (dates/IDs aside).

## 4. Accessibility and performance

- Lighthouse (or the browser's accessibility audit) on each screen: no contrast failures; tap targets ≥ 44 × 44 px.
- Keyboard: Tab through the shell and one form; focus is always visible; Escape closes the drawer.
- Each screen interactive in under 2 s on the counter tablet; signature drawing stays smooth.
- Time consent, intake and pickup end to end; each must be no slower than the baseline in `records/baseline.md`
  (SC-003).
- Dates and times on every screen still use the Europe/Madrid format (FR-012).
