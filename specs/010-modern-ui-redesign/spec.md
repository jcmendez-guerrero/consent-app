# Feature Specification: Modern UI Redesign Based on the Stitch Design

**Feature Branch**: `010-modern-ui-redesign`

**Created**: 2026-12-15

**Status**: Draft

**Input**: User description: "update the ui to be a modern application based on stich project 8484333022148978254"

## Design Reference

The visual source of truth for this feature is Stitch project `8484333022148978254`. Each screen of the app is
restyled after the closest Stitch screen (mapping in `research.md` R-02): layout, navigation pattern, component style (cards, buttons, inputs,
lists, badges), spacing, typefaces and typography scale. Where Stitch and the Mundo Mascotix brand colours disagree,
the brand colours win (see Assumptions).

The screens in scope are the screens the app has today:

| Area | Screen | Who uses it |
|------|--------|-------------|
| Access | Login | Staff |
| Home | Dashboard (open visits, recent closed visits) | Staff |
| Consent | Consentimiento Informado (new), confirm, edit | Staff + client at the counter |
| Consent | Remote signing page (signing device / link) | Client |
| Records | Documentación (blank paper forms to print: consent, intake, pickup) | Staff |
| Visit | Ficha de Ingreso (intake), incidents of a visit | Staff |
| Visit | Ficha de Entrega (pickup, surcharge, delivery signature) | Staff + client |
| Clients | Clientes (client list, client and pet detail) | Staff |
| Shell | Header / navigation, logout, empty, loading and error states | Everyone |

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Modern Shell and Navigation (Priority: P1)

A staff member signs in and lands in an app that looks and feels like a modern application: a consistent app frame
(brand header or side navigation as in the Stitch design), clearly marked current section, and the same visual language
on every screen. Moving between Dashboard, Consentimiento, Ingreso, Entrega, Documentación and Clientes takes one tap
from anywhere.

**Why this priority**: The shell is seen on every screen; restyling it first gives the whole app a modern look and sets
the shared components every other story reuses.

**Independent Test**: Sign in on the counter tablet and on a desktop browser, visit every section from the navigation
and confirm each one shows the new frame, highlights the current section, and that all existing features remain
reachable.

**Acceptance Scenarios**:

1. **Given** a signed-in staff member on any screen, **When** they look at the navigation, **Then** the current section
   is visually marked and every other section is reachable in one tap.
2. **Given** the app is opened on a tablet in portrait, a tablet in landscape and a desktop, **When** the screen loads,
   **Then** the layout adapts without horizontal scrolling and without hidden navigation items.
3. **Given** a staff member is on the Login screen, **When** it loads, **Then** it uses the Stitch design language (tokens, card, typography) with
   the Mundo Mascotix logo, and signing in works exactly as before.

---

### User Story 2 - Restyled Counter Flows: Consent, Intake and Pickup (Priority: P1)

The three form flows used at the counter (Consentimiento Informado, Ficha de Ingreso, Ficha de Entrega), including
the combined consent-and-entry flow, are restyled to the Stitch design: grouped sections as cards, clear step
progression, one primary action per screen, and a large, comfortable signature area. Every field, rule and document
they produce stays the same.

**Why this priority**: These flows are the core daily work and the moment the client sees the app; they gain the most
from a cleaner design and carry the highest risk if behavior changes.

**Independent Test**: Run each flow end to end on the counter tablet (new consent with signature, combined consent and
entry, intake for a pet with an active consent, pickup with late surcharge and signature) and compare the saved
records and generated PDFs with the same flows before the redesign.

**Acceptance Scenarios**:

1. **Given** a client signing a new consent, **When** they reach the legal text and acceptance blocks, **Then** the
   full legal text is shown unchanged, the photo/social-media opt-in is shown unselected, and the signature area is at
   least as large as today.
2. **Given** a pet without an active consent, **When** staff try to open the intake form for it, **Then** they are
   blocked or redirected exactly as today (or taken through the combined flow), in the new design.
3. **Given** a pickup later than the grace period, **When** staff open the Ficha de Entrega, **Then** the surcharge is
   shown inline on that screen, in the new design.
4. **Given** any of the three flows is completed, **When** the record is saved and the PDF generated, **Then** the
   stored data and the PDF content are identical to what the pre-redesign app produces for the same input.
5. **Given** a required field is missing, **When** staff try to continue, **Then** the error is visible without
   scrolling and is indicated by text or icon, not color alone.

---

### User Story 3 - Restyled Dashboard, Clients and Records (Priority: P2)

Staff use a redesigned Dashboard, Clientes and Documentación: summary cards and lists that follow the Stitch design,
readable at a glance, with clear empty, loading and error states.

**Why this priority**: These screens are used for lookup and follow-up rather than at the client-facing moment; they
benefit from the redesign but are less critical than the counter flows.

**Independent Test**: With seeded data, open Dashboard, open the client list in Clientes, open a client with several pets
and visits, and open Documentación; then repeat with an empty database and with the server unreachable.

**Acceptance Scenarios**:

1. **Given** clients and visits exist, **When** staff open the Dashboard, **Then** open visits and recent closed
   visits are shown in the Stitch card/list style with the same information as today.
2. **Given** no matching data, **When** a list is empty, **Then** a designed empty state explains what to do
   next.
3. **Given** the server is slow or unreachable, **When** a screen loads data, **Then** a loading state and then a clear
   error message with a retry option are shown.

---

### User Story 4 - Restyled Remote Signing Page (Priority: P3)

A client who signs on the dedicated signing device or through a signing link sees a clean, branded page in the new
design, focused only on reading and signing.

**Why this priority**: Used less often than the counter tablet, but it is client-facing and should match the new look.

**Independent Test**: Open a valid signing link on a phone and on the signing tablet, sign, and confirm the record is
completed as before; open an expired link and confirm the expiry message uses the new design.

**Acceptance Scenarios**:

1. **Given** a valid signing link, **When** the client opens it, **Then** the page shows the brand, the document to
   sign and the signature area in the new design, and the signature is saved as before.
2. **Given** an expired or already used link, **When** it is opened, **Then** a clear, designed message explains that
   the link is no longer valid.

### Edge Cases

- A Stitch screen has no counterpart in the app (or an app screen has no Stitch screen): the app screen follows the
  shared components and patterns of the closest Stitch screen; no new feature is added just because Stitch shows it.
- Stitch shows content, fields or actions the app does not have: they are not added; Stitch is used for look and
  layout, not for scope.
- Long values (long client names, long legal text, many pets or visits): text wraps or truncates with the full value
  available, and layouts do not break.
- Signing with a finger on a small screen: the signature area keeps its usable size and the page does not scroll
  while signing.
- Unsaved changes when leaving a form: the existing unsaved-changes warning keeps working in the new navigation.
- Printing or PDF: generated PDFs are out of scope for the redesign and must not change.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Every screen listed in the Design Reference MUST be restyled to follow the Stitch screen mapped to it
  in `research.md` R-02 (layout, navigation pattern and component style).
- **FR-002**: The app MUST use one shared set of visual building blocks (frame, navigation, cards, buttons, inputs,
  selectors, badges, dialogs, empty/loading/error states) on every screen, so no screen keeps the old style.
- **FR-003**: Brand colours MUST come from the Mundo Mascotix palette; status and text colours (success, warning,
  danger, info, secondary text, borders) MAY use the Stitch semantic values. All colours and the Stitch typefaces
  (Bricolage Grotesque for headings, Inter for body text) MUST be applied through the app's central design tokens; no
  screen may introduce colours or typefaces outside those tokens.
- **FR-004**: The redesign MUST NOT change any business behavior: fields collected, validations, routing guards
  (including the no-visit-without-active-consent guard and the combined flow), saved data, PDF content, legal text and
  its version, and the remote signing process.
- **FR-005**: The legal text MUST be displayed in full and unchanged, and the photo/social-media opt-in MUST be shown
  without pre-selection.
- **FR-006**: The late-pickup surcharge MUST stay inline on the Ficha de Entrega.
- **FR-007**: Every touch target MUST be at least 44 × 44 px; each form screen MUST present one clear primary action.
- **FR-008**: Validation errors MUST be visible without scrolling and MUST NOT rely on color alone.
- **FR-009**: Layouts MUST work without horizontal scrolling from phone width (360 px) to desktop width, with the
  counter tablet (portrait and landscape) as the primary target.
- **FR-010**: Every data-loading screen MUST show a loading state, an empty state and an error state with retry.
- **FR-011**: Text and interactive elements MUST meet WCAG 2.1 AA contrast and MUST be operable by keyboard with a
  visible focus indicator.
- **FR-012**: Dates and times MUST keep the Europe/Madrid format used today.
- **FR-013**: The signature area MUST be at least as large as today's on every device and MUST keep smooth drawing.

### Key Entities

No data entities change. The redesign affects presentation only; clients, pets, consents, visits, incidents,
documents and signatures keep their current structure.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of the screens in the Design Reference table use the new design; a side-by-side review against the
  Stitch project finds no screen still in the old style.
- **SC-002**: For the same input, records saved and PDFs generated after the redesign are identical to those before it
  in 100% of the verified flows (consent, combined consent and entry, intake, pickup, remote signing).
- **SC-003**: A staff member completes a new consent, an intake and a pickup on the counter tablet in no more time
  than before the redesign (measured on the same three scenarios).
- **SC-004**: Every screen loads in under 2 seconds on the counter tablet, and the app's download size grows by no more
  than 10% (any larger growth is justified in the change description).
- **SC-005**: An accessibility check of every screen reports no contrast failures and no touch targets under 44 × 44 px.
- **SC-006**: Counter staff, asked after one week of use, rate the new interface as easier or equally easy to use than
  the old one.

## Assumptions

- The Stitch project is used for look and layout only; it does not add, remove or change features. Anything Stitch
  shows that the app does not do is left out.
- Brand colours prevail over Stitch: if the Stitch design uses colors outside the Mundo Mascotix palette
  (#016581, #2F8198, #60ABB8, #F2F8F9, #002028), the brand values are used with the Stitch structure.
- Typefaces follow Stitch (decided by the owner on 2026-12-15): Bricolage Grotesque for headings and Inter for body
  text replace Montserrat in the app interface. Generated PDFs keep their current fonts.
- Light theme only; a dark theme is out of scope.
- The interface language stays Spanish with the current wording, except labels that Stitch renames for clarity that
  do not touch legal text.
- Generated PDFs, legal texts, the data model and server behavior are out of scope.
- The Stitch project holds a design system and reference screens for a wider platform (point of sale, inventory,
  clinical records, dashboard), not one screen per app page. Each app screen takes the closest Stitch screen's
  patterns; the mapping is in `research.md` (R-02).
