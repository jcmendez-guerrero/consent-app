# UI Contract: Tokens, Shared Components and Invariants

**Feature**: 010-modern-ui-redesign | **Date**: 2026-12-15

This contract fixes what pages may rely on. Sources: Stitch design-system manifest and the dashboard screen
(see [research.md](../research.md) R-02 to R-07).

## 1. Design tokens (`src/index.css`, `@theme`)

All colours used by pages come from these tokens. Adding a colour means adding a token here first. Per FR-003,
brand colours are only the `brand-*` scale (Coolors palette); the surface, text and status tokens are Stitch
semantic values.

| Token | Value | Use | Stitch source |
|-------|-------|-----|---------------|
| `brand-50` … `brand-900` | unchanged | Brand scale; `brand-600` (#016581) is primary | `primary-container` |
| `surface-ice` | #F2F8F9 | Page background | `surface-ice` |
| `surface-white` | #FFFFFF | Cards, sidebar, top bar | `surface-white` |
| `on-surface` | #002028 | Main text | `dark-surface-elevated` / brand text |
| `on-surface-variant` | #3F484D | Secondary text | `on-surface-variant` |
| `outline` | #6F787D | Muted labels, section captions | `outline` |
| `outline-variant` | #BFC8CD | Dividers, input borders | `outline-variant` |
| `success` / `success-subtle` | #2E7D4F / #E8F5EE | OK states, accepted clauses | same |
| `warning` / `warning-subtle` | #C87D0E / #FEF7EC | Pending, late pickup | same |
| `danger` / `danger-subtle` | #B3261E / #FDF2F2 | Errors, rejected clauses, destructive actions | same |
| `info` / `info-subtle` | #016581 / #E5F4F7 | Informational notices | same |
| `sev-leve`, `sev-moderado`, `sev-urgente` | unchanged | Lesion severity | — |

Typography (R-04): `--font-sans` = Inter (body, labels, inputs, buttons); `--font-display` = Bricolage Grotesque
(page, section and card titles, metric numbers). Both are loaded by one Google Fonts link in `index.html` that
replaces the Montserrat link. Scale (min. sizes for touch, R-05): page title 24 px/700 display, section title
20 px/600 display, card title 16 px/600 display, body 16 px, secondary 14 px, caption 12 px/600 uppercase tracking.

Radius: cards `rounded-xl` (12 px), controls `rounded-lg` (8 px), pills `rounded-full`. Elevation: cards `shadow-sm`,
drawer/dialogs `shadow-xl`. Motion: 150 ms hover/focus, 250 ms drawer.

Contrast pairs that MUST pass WCAG AA (4.5:1 for text): `on-surface` and `on-surface-variant` on `surface-white` and
`surface-ice`; white on `brand-600`; `success`, `warning`, `danger` text on their `-subtle` backgrounds. `outline` is
for 12 px+ labels only and is checked at implementation time; if it fails, `on-surface-variant` is used instead.

## 2. Shared components (`src/components/ui.jsx` and `src/components/Icon.jsx`)

Existing exports keep their names and props, so every page keeps compiling; only their look changes.

| Component | Props (unchanged unless marked) | New look |
|-----------|----------------------------------|----------|
| `Card` | `title, subtitle, children, className` | `bg-surface-white rounded-xl shadow-sm p-6`, title 16–20 px |
| `Field` | `label, required, error, children` | Label 14 px/600; error = danger text **with icon** below the input (not colour alone) |
| `inputCls`, `TextInput` | — | `rounded-lg border-outline-variant bg-surface-white min-h-11 px-3`, focus ring `brand-600` |
| `CheckBlock` | `titulo, texto, checked, onChange, obligatoria, labelAcepto` | Card-style block; checked = `info-subtle` + check icon |
| `ClauseBlock` | `titulo, texto, value, onChange` | Accept = `success`, reject = `danger`, each with icon + text |
| `PrimaryButton` | `children, ...props` | `bg-brand-600 hover:bg-brand-700 rounded-lg min-h-11 px-5 font-semibold` |
| `SecondaryButton` (**new**) | `children, ...props` | `bg-surface-ice border border-outline-variant text-brand-700` |
| `Chip` | `active, children, ...props` | Pill, `min-h-11`; active = `bg-brand-600 text-white` |
| `Aviso` | `tipo: info\|error\|ok` (**adds** `warning`) | `*-subtle` background + leading icon |
| `Badge` (**new**) | `tipo, children` | Small status pill (`*-subtle` bg, coloured text), for lists |
| `Estado` (**new**) | `tipo: cargando\|vacio\|error, mensaje, onReintentar?` | Centered icon + message; error shows a "Reintentar" button (FR-010). Used by Dashboard, Clientes, Ingreso, Entrega, VisitaIncidencias, FirmaRemota |
| `Icon` (**new**) | `name, className?, size?` | Inline SVG from a fixed set of Material Symbols paths; `aria-hidden` unless `label` given |

## 3. Shell (`src/App.jsx`)

- ≥ 1024 px: fixed sidebar 256 px (`surface-white`, logo, nav items with icon + label, active =
  `bg-brand-600 text-white`), top bar 56 px with page context and `LogoutButton`.
- < 1024 px: top bar with menu button (44 × 44 px) that opens the same nav as a drawer with a backdrop; closes on
  item tap, backdrop tap and Escape; focus moves into the drawer and back to the button.
- Nav items and routes are the six in `tabs` today; labels keep their Spanish wording (numbering "1 ·", "2 ·", "3 ·"
  may move into a small step badge).
- `/firmar/:token` keeps its own minimal layout (no sidebar, logo header only).
- `/login` has no shell: centered card on `surface-ice`.

## 4. Invariants (MUST hold after every task)

1. No change under `src/lib/`, `server/`, `src/components/dogViews.js`, `src/components/genericViews.js`.
2. `SignaturePad` and `DispositivoFirma` drawing/capture logic unchanged; the signature area is not smaller on any
   breakpoint than today.
3. Legal texts are rendered from `src/lib/legal.js` in full; `autoriza_fotos_redes` control rendered unselected by
   default.
4. Routes, route guards (`ProtectedRoute`, consent-blocking guard, combined flow) and API calls unchanged.
5. Late-pickup surcharge stays inline on `Entrega`.
6. No new runtime dependency; no new third-party network request (the font link changes families, not hosts).
7. No hex colour literals in `src/pages/**` or `src/components/**` (existing `accent-[#016581]` uses are replaced by
   a token; `PetSchematic` SVG fills use `var(--color-…)`). Two exceptions stay literal because they end up in
   output, not on screen: the signature ink `strokeStyle` in `SignaturePad.jsx` (embedded in PDFs) and the QR
   `color` in `DispositivoFirma.jsx`.
