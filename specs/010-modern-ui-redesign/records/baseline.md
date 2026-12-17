# Baseline before the redesign (spec 010)

Taken 2026-12-15 on commit `41d14cf` (latest `main`, PR #19 merged), before any UI change.

## T001 – Build sizes (`npm run build`)

| File | Bytes |
|------|------:|
| `index-*.js` | 813 252 |
| `html2canvas.esm-*.js` | 202 379 |
| `index.es-*.js` | 159 598 |
| `purify.es-*.js` | 30 469 |
| `index-*.css` | 35 220 |

Budget (constitution IV): the main `index-*.js` may grow at most 10 % (≤ 894 577 bytes) unless justified.

## T002 – Flows, screenshots and timing

- **Environment**: local PostgreSQL database `consent_ui_010`, app on port 3010 behind a local proxy on 3011 that
  adds the Easy Auth header (`dev@local.test`).
- **Test data**: tutor "Prueba Diseño Local", DNI 00000000T, tel. 600000000, email prueba@example.test; pet Toby
  (perro, Caniche, 5 años, 8 kg). Intake: service Dermospa Veterinario, 40 €, 60 min.
- **Flows run**: combined consent + intake with remote signing (quickstart rows 3, 6 and 11): consent form →
  "Consentimiento + ingreso" → device signing (tutor accepts mandatory clauses, signs; staff signs) → visit
  `vis_mxoenuhp_lss1d2` open on the Dashboard. Records created: client `cli_mxoenuh6_cxep4y`, consent
  `con_mxoenuhg_ds8wmh`.
- **Screenshots**: 12 routes × 768×1024, 1280×800 and 360×780 (36 PNG) in the session scratch folder
  `baseline-010/` (outside the repo), made with headless Chrome by `shots.sh`.
- **Load time** (localhost, desktop): DOMContentLoaded 53 ms, load 54 ms.
- **PDFs**: not saved as files. The PDF code (`src/lib/pdf.js`, `src/components/dogViews.js`,
  `genericViews.js`) is on the forbidden-path list, so PDF content cannot change; the quickstart §2 diff guard
  proves it.
- **Counter flow timing**: by-hand timing from first tap to saved has to be done by staff on the tablet; it was
  not measured in this session.
