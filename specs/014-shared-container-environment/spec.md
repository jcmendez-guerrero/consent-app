# Feature Specification: Move the Consent App to the Shared Hosting Environment

**Feature Branch**: `claude/bold-williams-41abe1`

**Created**: 2026-12-26

**Status**: Draft

**Input**: User description, with resource names, identifiers and addresses replaced by role names because this
repository is public: "Move the consent app from its own container environment into the shared one, so the old
environment can be deleted. No functional change to the app. Deploy a new app and a new operations job under new
names with identical identities, secrets, settings and scale; stop creating the app's own environment and subnet;
confirm the document storage is reachable from the shared network; leave the custom domain on the old app and hand
over the DNS records and commands to move it in a window the owner chooses. Do not delete anything old, do not
change the database, storage, key vault, network or shared environment, do not read or print secrets, and show a
preview before any deployment."

> **Outcome, 2026-12-26**: the owner changed the CNAME and asked for the old app, job, environment and subnet to be deleted
> before the domain was bound to the new app. The way back to the old app no longer exists. This replaces FR-009, FR-010 and FR-012
> where they rely on the old app. The release target is now the new app and job.

## Terms

| Term | Meaning |
|---|---|
| Old environment | The hosting environment used only by this app, with its own subnet |
| Shared environment | The existing hosting environment used by several apps, in the same private network |
| Old app / old job | The app and operations job running today in the old environment |
| New app / new job | Their replacements in the shared environment, under new names |
| Public address | The custom domain the counter staff use |
| Switch | Moving the public address from the old app to the new app |

## User Scenarios & Testing *(mandatory)*

### User Story 1 - The app runs in the shared environment, unchanged (Priority: P1)

As the app owner, I want a copy of the current app and its operations job running in the shared environment with
the same version, identities, settings and scale, so that I can confirm it works before any user depends on it.

**Why this priority**: Nothing else is possible until the new app is proven. It delivers value alone: it shows the
shared environment can host the app, at no risk to the counter.

**Independent Test**: Open the new app on its default address, sign in, and create, read and remove a test client
and a test document, while the public address keeps serving the old app.

**Acceptance Scenarios**:

1. **Given** the owner has approved the preview, **When** the new app is deployed, **Then** it answers on the shared
   environment's default domain and asks for sign-in exactly as the old app does.
2. **Given** a signed-in user on the new app, **When** they save a record and open it again, **Then** the saved
   data is shown, and it comes from the same database the old app uses.
3. **Given** a signed-in user on the new app, **When** they upload a consent document, **Then** it is stored, and
   the running new app can read its content back unchanged.
4. **Given** the new job, **When** it runs the database update step with no pending updates, **Then** it finishes
   successfully and changes nothing.
5. **Given** the old and new configurations side by side, **When** they are compared, **Then** the only differences
   are the name, the environment, the default address and the stored sign-in credential.

---

### User Story 2 - The owner moves the public address when they choose (Priority: P2)

As the app owner, I want exact DNS records and an ordered list of commands to move the public address and its
certificate, with a way back, so that I can make the switch in a quiet window without improvising.

**Why this priority**: Staff only benefit, and the old environment can only go, once the address has moved. It
depends on Story 1.

**Independent Test**: Review the instructions against the live configuration: every record has a type, name, current
value and new value, and every step has a check and a way back. The switch itself is run by the owner.

**Acceptance Scenarios**:

1. **Given** the new app is verified, **When** this feature's work ends, **Then** the public address still serves
   the old app and no DNS record has changed.
2. **Given** the instructions, **When** the owner follows them, **Then** the public address serves the new app with
   a valid certificate and sign-in works.
3. **Given** a problem during the switch, **When** the owner follows the way back, **Then** the public address
   serves the old app again, which is still running and unchanged.

---

### User Story 3 - Releases follow the live app (Priority: P3)

As the app owner, I want automatic releases to keep reaching whichever app serves the public address, so that the
move neither blocks a release nor sends it to an app nobody uses.

**Why this priority**: Today releases are tied to the old app by name. Without this, releases after the switch would
keep updating the old app, and would fail once it is deleted.

**Independent Test**: Before the switch, confirm a release updates the old app. Change the release target to the new
app and confirm the next release updates the new app and job, with the same checks and automatic way back.

**Acceptance Scenarios**:

1. **Given** the switch has not happened, **When** a change is merged, **Then** it is released to the old app, as
   today.
2. **Given** the owner has changed the release target as part of the switch, **When** a change is merged, **Then**
   it is released to the new app using the new job.
3. **Given** the release target is missing or incomplete, **When** a release starts, **Then** it fails with a clear
   message before changing anything.

---

### Edge Cases

- **The default address changes**: sign-in only accepts registered addresses, so the new app's default address must
  be registered before Story 1 can be tested. The public address is already registered and needs no change.
- **Both apps run at once**: they share one database and one document store. Records and signing sessions are kept
  in the database, so either app can read them. No database update may be released between verification and switch
  unless both apps can work with it.
- **The versions drift apart**: releases before the switch reach only the old app. The new app must be brought to
  the same version immediately before the switch.
- **The certificate is not ready**: a certificate that can only be issued after the DNS change would leave a gap
  without secure access. The instructions must obtain it first, or state the expected gap.
- **Sign-in not yet applied**: an app that is public before its sign-in rules exist would expose client data.
- **DNS caching**: some devices keep reaching the old app for a while after the switch, so it must stay running.
- **Verification reaches the CRM**: saving a consent can create a contact in the live CRM, and removing the client
  in the app does not remove that contact.
- **Storage is not reachable**: if the document store cannot be reached from the shared environment, work stops and
  the owner is told. The network and the storage are not changed.
- **The new app fails verification**: the old app is unaffected; the new one is corrected or left unused.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The app and the operations job MUST be deployed in the existing shared environment under new names;
  the old app and the old job MUST keep running unchanged.
- **FR-002**: The new app and job MUST use the same identities, application version, settings, secret references,
  computing resources and scale as the old ones, including the app's single permanent instance. The stored
  sign-in credential is the only permitted exception (see Assumptions).
- **FR-003**: The new app MUST apply the same sign-in rules as the old one: same identity provider, same accepted
  application, sign-in required everywhere and no public paths.
- **FR-004**: The deployment instructions MUST target the existing shared environment and MUST NOT create an
  environment or a subnet for this app.
- **FR-005**: The owner MUST be shown the plan before any file is edited, and a preview of every resource to be
  created or changed before any deployment. Nothing is deployed without their approval.
- **FR-006**: Whether the document store's private connection is reachable from the shared environment's network
  MUST be confirmed and reported, first from configuration and then by a real write and read from the new app.
- **FR-007**: The new app MUST be shown to read and write its database and to store and delete a document through
  its own screens. The app has no function that returns a stored document's content, so reading it back MUST be shown
  from inside the running new app with its own identity.
- **FR-008**: Verification MUST use a clearly labelled test client without real personal data, MUST remove its
  records and documents afterwards, and MUST NOT leave a contact in the CRM.
- **FR-009**: The public address MUST stay on the old app. The owner MUST receive the exact DNS records (type, name,
  current value, new value) and the ordered commands for the switch, each with a check, plus the way back.
- **FR-010**: Automatic releases MUST update the app that serves the public address: the old app until the switch
  and the new one after it. Changing the target MUST NOT require a code change.
- **FR-011**: Releases MUST keep their present safeguards: database update first, health check, and automatic return
  to the previous version.
- **FR-012**: The old app, job, environment and subnet MUST NOT be deleted. The owner MUST receive the list of what
  can be deleted after the switch is confirmed.
- **FR-013**: The database, document store, key vault, network and shared environment MUST NOT be changed, other
  than the new app and job placed in the environment and the test data of FR-008. The certificate that the switch
  needs is added by the owner in their window.
- **FR-014**: Secret values MUST NOT be read, displayed, logged or written to a file.
- **FR-015**: Files added or edited by this feature MUST NOT introduce real resource names, identifiers or addresses
  that are not already in the repository. Real values are given to the owner outside it.
- **FR-016**: The work MUST end with a report of what changed, what could not be verified, and the switch steps.
- **FR-017**: The new app MUST NOT be reachable from the internet until its sign-in rules are in force.

### Key Entities

- **App deployment**: a running copy of the app; has a name, environment, version, identity, settings, scale and
  default address. Two exist until the owner removes the old one.
- **Operations job**: the on-demand task that updates the database structure; same attributes, no address.
- **Public address**: the custom domain, its DNS records and its certificate; it points to one app at a time.
- **Release target**: which app and job automatic releases update; changed by the owner as part of the switch.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: The new app passes 100% of the verification checks (sign-in, save and read a record, store and read
  back a document) before the switch instructions are handed over.
- **SC-002**: A comparison of old and new configurations shows 0 differences beyond those listed in Story 1,
  scenario 5.
- **SC-003**: The public address has 0 minutes of interruption caused by the work up to the switch.
- **SC-004**: The switch interrupts the service for no more than 5 minutes, and the way back takes no more than
  15 minutes, not counting DNS caching. If the new certificate cannot be issued before the DNS change, the owner is told
  before any change reaches users and decides whether to accept a longer interruption.
- **SC-005**: After verification, 0 test records, documents or CRM contacts remain.
- **SC-006**: 0 secret values and 0 newly exposed resource names or identifiers appear in the repository, logs or
  reports.
- **SC-007**: Once the switch is confirmed, the owner can delete the old environment and its subnet with no effect
  on the app or its releases.

## Assumptions

- **Sign-in credential**: the old app's credential is stored inside that app and cannot be copied without reading
  it. The new app therefore gets its own credential for the same sign-in registration, stored without being shown.
  Creating it, and registering the new default address, needs the owner's approval at deployment time.
- **Release target**: releases stay on the old app until the switch, instead of updating both apps. This avoids
  running the database update twice and keeps one app in charge.
- **Verification data**: "its database" means the production database, because the new app's settings must be
  identical to the old app's. The trial database is not used or changed.
- **Existing names**: real names already published in earlier documents, and in the repository's history, are not
  cleaned up here.
- **Logs**: the new app's logs go to the shared environment's log store. The old log store is kept.
- The shared environment, its private network and its name resolution already exist and are maintained elsewhere.
- The owner controls the DNS zone of the public address and runs the switch and all deletions.

## Out of Scope

- Any change to what the app does or how it looks.
- Running the switch, changing DNS and deleting old resources.
- Reducing the permissions of the identity used by automatic releases.
