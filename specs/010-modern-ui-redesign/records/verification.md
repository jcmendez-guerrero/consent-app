# Verification of the redesign (spec 010)

Run 2026-12-15 against the local database `consent_ui_010` (see `baseline.md` for the setup), in the in-app browser
at 768×1024 (tablet), 375×812 (phone) and 1280×800 (desktop), plus headless Chrome screenshots of 12 routes at
360/768/1280 px (`after-010/` in the session scratch folder, next to the `baseline-010/` set).

## Guard checks (quickstart §2, T035)

Run against `HEAD` (= latest `main`, `41d14cf`); the local `main` ref was stale.

| Check | Result |
|-------|--------|
| Diff of `src/lib`, `server`, `dogViews.js`, `genericViews.js` | empty ✅ |
| Hex literals in `src/pages`, `src/components` | only `SignaturePad` strokeStyle and `DispositivoFirma` QR colours ✅ |
| Tailwind default-palette classes | none ✅ |
| Changed lines that are not classes/markup | none: only the shared state component, icons, badges and loading/error wording ✅ |

## Flows (T014, T028, T034)

| Flow | Result |
|------|--------|
| Shell at 1280 px: sidebar, active item, top bar with section and logout | ✅ |
| Shell at 375/768 px: menu button opens the drawer, focus on first item, Escape closes it and focus returns to the button | ✅ |
| No horizontal scroll on Inicio, Consentimiento, Ingreso, Entrega, Clientes, Documentación, Incidencias (768 px) and Inicio (375 px) | ✅ |
| Login page (no shell, centered card) | ✅ |
| Pickup of the baseline visit with device signing (tutor accepts clause, both sign) at 768 px | ✅ visit `entregada`, `firma_entrega_data` and `firma_tienda_entrega` stored, Dashboard shows "Entregada" |
| Signing page: logo header, signature area same size as baseline | ✅ |
| Expired/invalid signing link | ✅ "Sesión no disponible" card |
| Consent-blocking guard, combined flow, routes | code unchanged (guard diff above); combined flow exercised in the baseline run |

## Accessibility (part of T036)

- Contrast of every token pair computed (WCAG formula): all ≥ 4.5:1. `success` on `success-subtle` was 4.497:1 with
  the Stitch value, so `--color-success` is `#2b774b` (4.87:1).
- Touch targets measured in the browser on all staff routes: every button, link and input ≥ 44 px, except links
  inside running text. Two back links were raised to 44 px.
- Lighthouse accessibility (mobile profile, Chrome DevTools) after the fixes below:

  | Screen | Accessibility |
  |--------|--------------:|
  | Inicio | 100 |
  | Consentimiento | 100 (was 98: an `h4` skipped a heading level; all `h4` became `h3`, same classes) |
  | Clientes | 100 |
  | Ingreso | 100 |
  | Entrega | 100 |
  | Documentación | 100 |
  | Signing page (invalid link) | 100 (was 95: no `<main>` landmark; added to the signing layout and Login) |

  Login was not audited on its own: the local auth proxy signs every request in, so `/login` redirects. The only
  best-practices finding is the expected 404 from the invalid signing link.

## Performance (T037)

| File | Before | After | Δ |
|------|-------:|------:|--:|
| `index-*.js` | 813 252 | 828 378 | +1.9 % |
| `index-*.css` | 35 220 | 35 194 | −0.1 % |
| other chunks | unchanged | unchanged | 0 |

Within the 10 % budget. Fonts: one Google Fonts request (Bricolage Grotesque + Inter) replaces the Montserrat one.

## Tests (T038)

`npm test`: 29 pass, 0 fail. `npx eslint src`: no findings.

## Convergence pass (T042–T054)

Checked at 768 × 1024 against the same local database (a second test pet, "Luna", was added to the test client to
exercise the tabs):

| Item | Result |
|------|--------|
| Sticky action bar on Consentimiento, Confirmar, Editar, Ingreso, Entrega (T042) | ✅ bar 126 px high on Consentimiento with 3 actions; buttons stay 44 px. It sticks while its own card is on screen (CSS sticky is bound to its container), not from the top of the page |
| Signing page: error next to the final button, no overflow under the header (T043) | ✅ code; error path not triggered by hand |
| Reduced-motion spinner (T044) | ✅ code |
| Charges: aligned amounts, "Demora" badge on late surcharge (T045) | ✅ code; no late pickup in the test data |
| Pet picker selected state with check icon and badges (T046) | ✅ |
| Signing-device status as badges/notices (T047) | ✅ code |
| Signature pad clear button icon (T048) | ✅ |
| Treatment entry (T049) | no change needed: one save button, already primary |
| Clientes pets as tabs (T050) | ✅ tabs switch between Luna and Toby; single-pet clients show no tab strip |
| Dashboard metric strip (T051) | ✅ 0 in the shop / 1 check-in today / 1 client |
| Documentación blank forms as list rows (T052) | ✅ |
| `.claude/launch.json` back to the committed version (T053) | ✅ |
| Unreachable `/login` route removed (T054) | ✅ login still renders without the shell |

## Not done here

- T039 final gate on the real counter tablet (all 14 quickstart rows, PDF comparison, by-hand timing).
