# Feature Specification: Dark Mode, Global Search, Collapsible Menu and Reorganized Clients Page

**Feature Branch**: `013-ui-shell-clients`

**Created**: 2026-12-19

**Status**: Draft

**Input**: User description: "The ui is missing multiple stuff like the dark mode, the search var and can't collapse the
lateral menu, also, it is required to change the clients page as per looks really unordered it is needed to have modern
ui for that and organization for it. use ui-ux-pro if needed and remember tha the design is at stich"

## Design Reference

The visual source of truth is Stitch project `8484333022148978254`, the same one used in spec 010. Spec 010 left out the
dark theme, the search bar and the menu collapse control; this feature adds them and replaces the Clientes layout.

| Need | Stitch reference | What is taken |
|------|------------------|---------------|
| Dark mode | The five "(Dark Mode)" screens and the theme button in the top bar | Dark surfaces, text and status colours; button position |
| Search bar | Top bar of "Historias Clínicas & Pacientes" | Search field in the top bar with its shortcut hint |
| Collapsible menu | "Colapsar menú" button at the top of the side menu | Control and its position |
| Clientes page | "Historias Clínicas & Pacientes" (light and dark) | List beside the record, summary header, tabs, timeline |

Stitch is used for look and layout, not scope. Modules, figures and actions it shows that the app does not have
(notifications, branch selector, pharmacy, vital signs, billing, WhatsApp) are not added.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Organized Clients Page (Priority: P1)

A staff member opens Clientes and sees a compact, alphabetical list of clients instead of one long page with every
client's data and buttons open at once. They filter the list, pick a client, and see only that client's record: who the
client is and how to contact them, their pets, and for the selected pet the consent status, visits and treatments. The
everyday action stands out; rare or destructive ones (revoke, export, delete) are kept apart.

**Why this priority**: This is the page the owner describes as disordered. It gets worse with every new client, and it
is where consents and data-protection rights are handled.

**Independent Test**: With at least 50 clients, some with several pets, find a given client, identify their consent
status, and run every action available on today's page from the new layout.

**Acceptance Scenarios**:

1. **Given** many clients exist, **When** staff open Clientes, **Then** they see a compact list where each entry shows
   the client's name, their pets' names and whether any pet lacks an active consent, with no per-client action buttons.
2. **Given** the client list, **When** staff type part of a client or pet name, DNI/NIE, phone, email or microchip in
   the list filter, **Then** only matching clients remain and the number of results is shown.
3. **Given** a wide screen, **When** staff select a client, **Then** the record opens beside the list, the selected
   entry is marked, and the list keeps its filter and scroll position.
4. **Given** a phone or portrait tablet, **When** staff select a client, **Then** the record takes the whole content
   area with a visible way back to the list, which keeps its filter and scroll position.
5. **Given** a client with several pets, **When** staff open the record, **Then** they can switch pets and the consent,
   visits and treatments shown always belong to the selected pet, whose name is visible.
6. **Given** a pet without an active consent, **When** staff view it, **Then** the missing, revoked or rejected status
   is stated in words and "Firmar consentimiento" is the primary action.
7. **Given** a pet with an active consent, **When** staff view it, **Then** its date, whether it was signed on paper,
   the photo authorization, and the download, edit, upload-paper and revoke actions are grouped together.
8. **Given** staff choose to revoke a consent or delete a client, **When** they press the action, **Then** a
   confirmation names the pet or client and the consequence, and nothing changes unless they confirm.

---

### User Story 2 - Find Anyone from Any Screen (Priority: P1)

With a client at the counter, a staff member types a name, phone number or microchip in the search bar at the top of any
screen and goes straight to that client or pet.

**Why this priority**: Looking up a client is the most frequent step at the counter and today it means scrolling a long
page.

**Independent Test**: From each section, search for a known client by each supported field and open the result.

**Acceptance Scenarios**:

1. **Given** a signed-in staff member on any staff screen, **When** they type at least two characters in the search bar,
   **Then** matching clients and pets appear as they type, each with enough detail to tell similar names apart.
2. **Given** a list of results, **When** staff choose a client or a pet, **Then** that client's record opens in Clientes,
   with the chosen pet selected.
3. **Given** a name with accents or capitals ("Méndez"), **When** staff type "mendez", **Then** it is found.
4. **Given** a phone or ID stored with spaces, dashes or prefix, **When** staff type only its digits, **Then** it is
   found.
5. **Given** nothing matches, **When** the search finishes, **Then** a message says so and offers to register a new
   client.
6. **Given** a keyboard, **When** staff press the shortcut shown in the bar, **Then** the search gets focus, arrow keys
   move through results, Enter opens one and Escape closes the list.
7. **Given** a form with unsaved changes, **When** staff choose a result, **Then** they are asked to confirm before
   leaving the form, and cancelling keeps everything they typed.

---

### User Story 3 - Dark Mode (Priority: P2)

A staff member switches the app between light and dark from the top bar, and the choice is remembered on that device.

**Why this priority**: It improves comfort in low light and completes the Stitch design, but no task depends on it.

**Independent Test**: Switch to dark, visit every staff screen, reload and sign in again; then capture a signature and
generate a PDF and compare both with the light theme.

**Acceptance Scenarios**:

1. **Given** any staff screen, **When** staff press the theme button, **Then** the whole app changes at once without
   reloading or losing what was typed.
2. **Given** a chosen theme, **When** the app is reloaded or the staff member signs in again on that device, **Then** the
   same theme appears from the first moment, without a flash of the other one.
3. **Given** no theme was ever chosen on the device, **When** the app opens, **Then** it follows the device's setting.
4. **Given** dark mode is on, **When** a client signs, **Then** the signature area stays light with dark ink, and the
   saved signature and PDF look the same as in light mode.
5. **Given** dark mode is on, **When** staff view consent statuses, errors, warnings and body-diagram marks, **Then** all
   remain readable and distinguishable.

---

### User Story 4 - Collapsible Side Menu (Priority: P2)

On a wide screen, a staff member collapses the side menu to a narrow strip of icons to gain space for forms and the
clients page, and expands it again when needed.

**Why this priority**: It gives useful room on landscape tablets, but all work can be done without it.

**Independent Test**: Collapse the menu on a landscape tablet, visit every section, reload, and expand it again.

**Acceptance Scenarios**:

1. **Given** the side menu is expanded, **When** staff press the collapse control, **Then** it shrinks to icons and the
   content uses the freed width.
2. **Given** the menu is collapsed, **When** staff look at it, **Then** the current section is still marked, every section
   is one tap away, and each icon's name is available on hover, on keyboard focus and to screen readers.
3. **Given** staff collapsed the menu, **When** they reload or come back later on that device, **Then** it is still
   collapsed.
4. **Given** a screen too narrow for a fixed side menu, **When** staff open the menu, **Then** the existing slide-in menu
   works as today, with full labels, whatever the collapse choice.

### Edge Cases

- No clients yet: the page explains that clients are registered by signing a consent and links to it.
- The filter matches nobody: a "no results" message offers to clear the filter; it differs from "no clients yet".
- Two clients share a name: list and search results show a second detail (phone or ID) to tell them apart.
- A client has no pets, or a pet has no breed, microchip, visits or treatments: each gap shows a short message.
- The open client is deleted: the record closes, the list updates and another client is not opened by accident.
- A link points to a client or pet that no longer exists: a clear message and the list are shown, not a blank page.
- Treatment history fails to load: an error with retry is shown, never "no treatments", which would be false.
- Downloading, exporting, uploading, revoking or deleting fails: the error is shown next to the action, and the data on
  screen does not pretend it worked.
- Data is still loading or the server is unreachable: search says so instead of reporting "no results".
- Staff switch pets or clients while a history or upload is in progress: the result never appears under another pet.
- The device blocks saving preferences: theme and menu still work for the session.
- Brand logo in dark mode: it stays legible, with no unintended light box around it.

## Requirements *(mandatory)*

### Functional Requirements

**Clients page**

- **FR-001**: Clientes MUST present a compact client list and the record of one selected client at a time, instead of
  every client's full data.
- **FR-002**: Each list entry MUST show the client's name, a second identifying detail, pet names and a worded indicator
  when any pet lacks an active consent.
- **FR-003**: Staff MUST be able to filter the list by client name, DNI/NIE, phone, email, pet name and microchip, and to
  show only clients with a pet that lacks an active consent.
- **FR-004**: The record MUST be organized into: client identity and contact, pet selector, and for the selected pet its
  consent, visits and treatment history, most recent first.
- **FR-005**: Every action on today's page MUST remain available: sign, download, edit and revoke a consent, upload a
  paper consent, view treatment history, export the client's data, and delete the client.
- **FR-006**: The view MUST show at most one primary action. Revoke, export and delete MUST be visually separated from
  everyday actions.
- **FR-007**: Revoking and deleting MUST require a confirmation that names the pet or client and the consequence.
- **FR-008**: A client's record MUST have its own address that can be reloaded and reached with the browser's back
  button. The address MUST NOT contain personal data such as names, DNI/NIE or phone numbers.

**Search**

- **FR-009**: Every staff screen MUST show the search in the top bar; on narrow screens it MAY shrink to a button that
  opens it.
- **FR-010**: Search MUST cover the fields listed in FR-003, and MUST ignore capitals, accents, spaces and punctuation.
- **FR-011**: Results MUST distinguish clients from pets and open the matching client record, with the pet selected when
  a pet was chosen.
- **FR-012**: Search MUST be fully usable by keyboard and by touch, and the number of results MUST be announced to screen
  readers.
- **FR-013**: Search terms MUST NOT be stored, sent to third parties or placed in page addresses.
- **FR-014**: Choosing a result while a form has unsaved changes MUST ask for confirmation first.

**Dark mode**

- **FR-015**: The top bar MUST offer a control to switch between light and dark, and its accessible name MUST state what
  it will do.
- **FR-016**: The chosen theme MUST be remembered per device; without a choice, the app MUST follow the device setting.
- **FR-017**: All staff screens, including sign-in, dialogs and empty, loading and error states, MUST support both themes
  using the central design tokens, with the Stitch dark screens as reference.
- **FR-018**: Signature areas MUST stay light with dark ink in both themes. Saved signatures and generated PDFs MUST NOT
  depend on the theme.
- **FR-019**: The remote signing page that clients open MUST always use the light theme.

**Side menu**

- **FR-020**: On screens wide enough for the fixed side menu, staff MUST be able to collapse it to icons and expand it
  with one action, and the choice MUST be remembered per device.
- **FR-021**: The collapsed menu MUST keep the current section marked and give each icon an accessible name and a visible
  label on hover and focus.

**Common**

- **FR-022**: Both themes MUST meet WCAG 2.1 AA contrast, show a visible keyboard focus, keep touch targets of at least
  44 × 44 px, and never convey a status by colour alone.
- **FR-023**: Layouts MUST work without horizontal scrolling from 360 px to desktop width.
- **FR-024**: The feature MUST NOT change legal text or its version, saved client, pet, consent or visit data, the rule
  that blocks visits without an active consent, or PDF content.

### Key Entities

No business data changes. One new item is kept on the device only:

- **Display preferences**: the theme (light, dark, or not chosen) and the menu state (expanded or collapsed). They hold
  no personal data and are shared by everyone who uses that device.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: With 200 clients, staff reach a given client's record in under 10 seconds from any screen.
- **SC-002**: Search and filter results appear to update instantly (under 0.3 seconds after typing) with 200 clients.
- **SC-003**: Staff can tell whether a pet has an active consent within 5 seconds of opening its client's record.
- **SC-004**: 100% of the actions on the previous Clientes page still work, including export, deletion and revocation.
- **SC-005**: An accessibility check of every staff screen in both themes finds no contrast failures and no touch targets
  under 44 × 44 px.
- **SC-006**: Signatures and PDFs produced in dark mode match those from light mode in every form flow.
- **SC-007**: Theme and menu choices survive a reload in 100% of attempts, with no visible flash of the other theme.
- **SC-008**: On screens from 1024 to 1280 px wide, collapsing the menu gives the content at least 170 px more width.
- **SC-009**: The owner, reviewing the new Clientes page next to the Stitch reference, accepts it as organized and modern.

## Assumptions

- This feature replaces two decisions of spec 010: "light theme only" and "Clientes has no search". Its other rules stay
  in force, including the brand colours, typefaces and touch sizes.
- Search covers clients and pets only. Visits, documents and menu sections are not searched.
- Search and filtering use the client and pet data the app already loads for signed-in staff; no new personal data is
  collected or exposed.
- Expected volume is a single shop with up to a few hundred clients.
- Preferences belong to the device, not the staff account, because the counter tablet is shared.
- Editing a client's contact details and registering clients outside the consent flow are not part of this feature.
- The interface stays in Spanish.
- The unsaved-changes question applies to leaving through search. Today's menu links do not ask, and that is unchanged.
