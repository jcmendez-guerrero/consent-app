# Feature Specification: Lower-Cost Database (PostgreSQL) and Hosting Evaluation

**Feature Branch**: `009-postgresql-container-migration`

**Created**: 2026-11-24

**Status**: Draft

**Input**: User description: "want to migrate to postgresql due that the SQL costs are quite high at the moment, also, evaluate if it is better to move to a container app rather than having the app service and implement as well"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Same App, Same Data, Lower Database Bill (Priority: P1)

The owner of the DermoSpa consent app pays too much for the current managed SQL database for what is a small, counter-operated tool. They want every record the app holds today (clients, pets, signed consents, visits, charges, remote signing sessions, treatments) to live in a PostgreSQL database instead, with the app behaving exactly as before: staff and tutors must not notice any difference except that the first action after a quiet period is no longer slow.

**Why this priority**: This is the stated goal of the request. Without a faithful, verified copy of the data running on the cheaper database, nothing else (cutover, hosting) has any value. It also carries the legal weight: consent records are evidence under data-protection rules and cannot be altered or lost by a technology change.

**Independent Test**: Take a copy of the production data, load it into a fresh PostgreSQL database, point a non-production copy of the app at it, and run every existing flow end to end. Compare record counts and the evidence fields of every consent against the source; both must match exactly.

**Acceptance Scenarios**:

1. **Given** the production data set, **When** it is moved to the new database, **Then** the number of records of every kind (clients, pets, consents, visits, charges, contacts, signing sessions, treatments) equals the source, and a record-by-record comparison finds no difference in any stored value.
2. **Given** a consent signed before the move, **When** staff opens it afterwards, **Then** its signature, signing date and time, accepted legal text version, content fingerprint, acceptance decisions and "created by" are identical to before, and the privacy rights actions (export, full suppression, revocation) still work on it.
3. **Given** the app running on the new database, **When** staff completes each existing flow (consent, intake, delivery, combined consent and intake, tablet signing, paper consent upload, contact lookup in the external CRM), **Then** each flow produces the same results as before the move.
4. **Given** a client record with a national ID, **When** staff tries to create another client with the same ID written in different upper/lower case, **Then** the app still rejects it as a duplicate, as it does today.
5. **Given** the app has not been used for many hours, **When** the first member of staff opens it in the morning, **Then** it responds without the long wait that today's auto-pausing database can cause.
6. **Given** an empty new database, **When** the project's schema setup is run, **Then** it builds the complete structure from scratch and records which schema changes were applied, so future changes can be applied in order exactly as today.

---

### User Story 2 - Switch Over in a Short, Rehearsed Window With a Way Back (Priority: P2)

The owner (or whoever operates the deployment) moves production from the old database to the new one outside store opening hours, in a window that is short and announced, after having rehearsed the whole procedure on a copy. If something goes wrong after the switch, there is a documented, tested way to go back to the previous setup without losing the consents and visits created in the meantime.

**Why this priority**: Real clients' legal documents and in-store operations are at stake; a switch with no rehearsal or no way back is an unacceptable risk even if the migration itself is correct. It is P2 because it depends on the faithful copy from User Story 1.

**Independent Test**: Run the complete switch procedure twice on a copy of production in a non-production environment: once ending in "accept" and once ending in "go back". Measure the time the app was unavailable and confirm no data was lost in either path.

**Acceptance Scenarios**:

1. **Given** a rehearsal on a copy of production data, **When** the procedure is run from start to finish, **Then** a written result shows the elapsed unavailability, the record-count comparison and the evidence-field comparison, all passing.
2. **Given** the real switch is scheduled, **When** the window starts, **Then** staff are told in advance and no new records can be written to the old database after the final copy is taken.
3. **Given** a remote signing session was open on a tablet when the window started, **When** the switch completes, **Then** that session is closed cleanly, no half-signed record exists, and staff can resend it to the tablet.
4. **Given** the switch has completed and a blocking problem is found within the acceptance period, **When** the owner decides to go back, **Then** service resumes on the previous setup within the time promised in the plan, and the records created since the switch are carried back or listed for re-entry, so none is silently lost.
5. **Given** the acceptance period has passed with the owner's approval, **When** the old database is retired, **Then** its personal data is deleted and the deletion is recorded.

---

### User Story 3 - Decide Whether Container Hosting Beats the Current Web Hosting (Priority: P2)

The owner wants an evidence-based answer to "is it better to run the app as a container application instead of on the current web-app hosting?". They receive a short written comparison of the two options for this specific app (small internal tool, handful of users at a counter, tablets in the store), ending in a clear recommendation they can approve or reject.

**Why this priority**: The hosting choice affects cost, reliability and effort for years, but it is a decision, not a build task. It must be settled before any hosting change is made, and it can be done in parallel with the database work.

**Independent Test**: Hand the written comparison to the owner and check that every criterion in the requirements is covered with numbers or concrete findings, that it ends with one recommendation, and that the owner can approve or reject it without needing further technical explanation.

**Acceptance Scenarios**:

1. **Given** the current monthly cost of hosting and database, **When** the comparison is written, **Then** it states the expected monthly cost of each hosting option at this app's real load, using the same period and units as the baseline.
2. **Given** the app's current capabilities (same sign-in for staff, private connection to the database, background cleanup of expired data, rate limits, file storage for uploaded consents), **When** each option is assessed, **Then** the comparison states for each capability whether it is kept as is, kept with changes, or lost.
3. **Given** the comparison, **When** the owner reads it, **Then** it contains one recommendation (stay, or move), the main risks of that recommendation and what it would cost in effort to do.
4. **Given** the owner rejects the recommendation or the result is "stay", **When** the work continues, **Then** hosting remains unchanged and only the database migration proceeds.

---

### User Story 4 - Move the App to Container Hosting if the Decision Says So (Priority: P3)

If, and only if, the approved decision from User Story 3 is to move, the app is run as a container application with the same behaviour for staff and tablets: same sign-in, same address (or a controlled redirect), same background duties, and a repeatable procedure to publish updates.

**Why this priority**: It is conditional on a decision that does not exist yet and is lower value than the database cost saving, so it is last. It is independently deployable after the database work.

**Independent Test**: With the approved decision in hand, deploy the app on the new hosting in a non-production environment, run the same end-to-end checks used for the database migration, and publish one trivial update using the documented procedure to prove it is repeatable.

**Acceptance Scenarios**:

1. **Given** the approved decision is "move", **When** the app is deployed on the new hosting, **Then** an unauthenticated request is rejected exactly as today and a signed-in member of staff sees their identity recorded as the creator of new records.
2. **Given** the app is running on the new hosting, **When** the periodic cleanup of expired combined signing sessions is due, **Then** it still runs even if the platform has stopped idle copies or runs more than one copy, and expired personal data does not outlive its allowed period.
3. **Given** the tablets and counter workstations already know the old address, **When** the hosting is switched, **Then** they keep working without staff re-configuring them, or the exact steps to re-point them are part of the switch plan.
4. **Given** a code change, **When** the operator follows the documented procedure, **Then** the new version is live on the new hosting without manual one-off steps, and the previous version can be restored if needed.
5. **Given** the move is complete and accepted, **When** the old web-app hosting is retired, **Then** nothing still in use depends on it.

---

### Edge Cases

- A member of staff or a tablet saves a record in the middle of the switch window: no write may land in the old database after the final copy, and no write may be accepted and then lost.
- The database copy contains accented characters, the letter ñ, very long free-text notes, empty versus missing values, and large handwritten signatures (several hundred kilobytes each): all must arrive unchanged.
- Dates and times near the daylight-saving change in Madrid: stored moments must still display as the same local date and time as before, and visit dates (date only) must not shift by a day.
- Money amounts (prices, surcharges, retained amounts) must keep exactly two decimals with no rounding drift.
- Rules the old database enforced silently (national ID unique regardless of letter case, only one handling surcharge per visit, only valid states, well-formed structured fields, a pet's records cannot point to a non-existent client) must still be enforced by the new one; otherwise duplicates or orphan records could appear.
- If the hosting later stops idle copies of the app, the first request after the stop must not make a tablet in front of a tutor wait noticeably.
- If more than one copy of the app can run at once, rate limits and the periodic cleanup must still behave correctly (limits not multiplied by the number of copies, cleanup not skipped).
- The database becomes unreachable after the switch: staff must see a clear, non-technical error and no personal data may appear in error messages or logs.
- The projected cost of the new setup turns out not to be lower than today's for the real usage: the owner must be told before the switch, not after.
- The old public address is bookmarked on tablets or embedded in links and QR codes already shown on screen; changing it must not strand a tutor halfway through signing.

## Requirements *(mandatory)*

### Functional Requirements

**Database migration**

- **FR-001**: The system MUST store all its persistent business data in PostgreSQL once the migration is complete, with no remaining runtime dependency on the previous SQL database.
- **FR-002**: The migration MUST carry over every existing record of every kind with no loss, no duplication and no alteration of any stored value, and MUST produce a verification report showing per-kind record counts and a field-level comparison, both passing.
- **FR-003**: Every consent record MUST keep, unchanged, its signature, signing moment, accepted legal text version, content fingerprint, acceptance decisions, revocation state and creator (constitution Principle V).
- **FR-004**: Stored moments in time MUST represent the same instant as before, visit dates MUST represent the same calendar day, and monetary amounts MUST keep their exact values and two-decimal precision.
- **FR-005**: The new database MUST enforce the same data rules the previous one enforced: unique national ID ignoring letter case, a single handling surcharge per visit, only allowed state values, well-formed structured fields, and referential integrity between clients, pets, consents and visits.
- **FR-006**: Every existing function of the app MUST behave identically after the migration, including the server-side guarantee that no visit exists for a pet without an active consent (except the combined consent-and-intake flow), the privacy rights actions (export, full suppression, revocation), remote tablet signing, paper consent upload and the external CRM contact lookup.
- **FR-007**: The project MUST keep one repeatable, ordered way to build and update the database structure, usable on an empty database and on the migrated one, with a record of which changes were applied.
- **FR-008**: The app MUST reach the database without a database password stored in source code or in production application settings, using the identity the hosting platform gives the app, as it does today.
- **FR-009**: The new database MUST NOT be reachable from the public internet beyond what is reachable today, and personal data MUST stay inside the European Union.
- **FR-010**: The new database MUST provide automatic backups with at least the recovery period the current one offers, and one restore MUST be tested successfully before the switch.
- **FR-011**: The first request after a long idle period MUST NOT be delayed by the database having to wake up.

**Cost**

- **FR-012**: Before any change, the current monthly cost of the database and of the hosting MUST be recorded as a baseline over one full recent billing period, broken down by resource.
- **FR-013**: Before the switch, a projected monthly cost of the new setup MUST be compared with the baseline and approved by the owner; if the projection is not lower, the owner MUST be informed and decide whether to continue.
- **FR-014**: After one full billing period on the new setup, the actual cost MUST be compared with the baseline and the result recorded.

**Cutover and rollback**

- **FR-015**: The switch MUST be rehearsed at least once on a copy of production data, and the result (unavailable time, comparisons, problems found) MUST be recorded before the real switch.
- **FR-016**: The real switch MUST happen outside store opening hours, with staff notified beforehand, and MUST guarantee that no record is written to the old database after the final copy.
- **FR-017**: Remote signing sessions open at the time of the switch MUST be closed without leaving a partially recorded consent or visit, so that staff can resend them.
- **FR-018**: A documented rollback procedure MUST exist, with the conditions that trigger it, the time it takes, and how records created after the switch are carried back or listed for re-entry; it MUST be rehearsed once.
- **FR-019**: The old database MUST be kept untouched and unused for an agreed acceptance period, then its personal data MUST be deleted and the deletion recorded.

**Hosting evaluation and, if chosen, move**

- **FR-020**: A written evaluation MUST compare the current web-app hosting with container hosting for this app, covering at least: monthly cost at real load, behaviour after idle periods, staff sign-in integration, private connection to the database, handling of identities and secrets, repeatable deployment, logging and diagnostics, support for the periodic background cleanup and for rate limiting, effort and risk of moving, and effort of day-to-day operation.
- **FR-021**: The evaluation MUST end in a single recommendation with its rationale and main risks, and the owner MUST approve or reject it in writing before any hosting change is made.
- **FR-022**: If the decision is to stay, the hosting MUST remain unchanged and the decision MUST be recorded; if the decision is to move, FR-023 to FR-026 apply.
- **FR-023**: On container hosting, staff sign-in MUST remain mandatory for every page and every data endpoint, unauthenticated requests MUST be rejected as today, and the signed-in identity MUST still be recorded as creator of new records.
- **FR-024**: On container hosting, the periodic deletion of expired combined signing sessions MUST keep running regardless of idle shutdown or multiple running copies, and rate limiting MUST remain effective.
- **FR-025**: Moving hosting MUST NOT strand devices that use the old address: either the address is preserved, a redirect is in place for a stated period, or the re-pointing steps are part of the switch plan.
- **FR-026**: Publishing a new version MUST be a documented, repeatable, operator-started procedure that allows returning to the previous version.

**Quality gates**

- **FR-027**: The project documentation (deployment guide, setup instructions, example configuration) MUST describe the new reality and no longer describe the retired database or, if applicable, the retired hosting.
- **FR-028**: Before production use, the change MUST pass the constitution's security review gate for networked backends: no new public exposure, authentication intact, no personal data in logs or error messages.
- **FR-029**: The change MUST NOT alter any legal text or the legal version, and MUST NOT introduce dependencies with blocking known vulnerabilities according to the project's dependency review.

### Key Entities *(include if feature involves data)*

- **Business records (unchanged in meaning)**: clients, pets, consents (with signature, legal version and fingerprint), visits, visit charges, visit contacts, treatments and remote signing sessions. The feature changes where they are stored, not what they mean.
- **Cost baseline**: the recorded monthly cost per resource before the change, plus the projected and the actual cost after it; used to prove the saving.
- **Migration verification report**: evidence that the new store matches the old one (per-kind counts and field-level comparison), produced for the rehearsal and for the real switch.
- **Cutover and rollback plan**: the ordered steps, the unavailability window, the acceptance period and the go-back procedure.
- **Hosting decision record**: the comparison, the recommendation, the owner's approval or rejection and the date.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: The monthly cost of the database is at least 30% lower than the recorded baseline, confirmed after one full billing period (the percentage is adjustable once the baseline is known).
- **SC-002**: 100% of existing records are present after the switch, and 100% of consent records match the source in every evidence field; the verification report shows zero differences.
- **SC-003**: The planned unavailability during the real switch is no more than 30 minutes, outside store opening hours.
- **SC-004**: Every existing end-to-end flow (consent, intake, delivery, combined consent and intake, tablet signing, paper consent upload, privacy rights actions, CRM contact lookup) is exercised on a real counter device and tablet after the switch with the same results as before, and zero regressions are found.
- **SC-005**: The first request after at least 8 hours of inactivity is answered in under 5 seconds, and normal page loads stay under 2 seconds (today the first request after a pause can take up to a minute).
- **SC-006**: The rollback procedure is rehearsed once and restores service on the previous setup in under 30 minutes without silently losing any record.
- **SC-007**: A hosting decision record covering every criterion in FR-020 is delivered and approved or rejected by the owner before any hosting change is made.
- **SC-008**: A database restore from backup is demonstrated once before the switch, recovering the data to a point within the last 24 hours.
- **SC-009**: The old database's personal data is deleted within 7 days after the agreed acceptance period ends, and the deletion is recorded.
- **SC-010**: The security review finds no new public exposure and no personal data in logs or error messages.

## Assumptions

- There is a single production environment holding real client data; the other resources are for rehearsal only.
- The data volume is small (a single store's clients, pets and visits), so a complete copy can be made within the 30-minute window; this is confirmed during the baseline step.
- The 30% cost target in SC-001 is a starting figure because the request states high cost but gives no number; the owner can adjust it once the baseline is captured.
- The acceptance period before the old database is retired is 30 days by default; the owner can shorten it, but personal data is not kept in two places longer than needed.
- If the hosting evaluation recommends staying, "implement" for hosting means recording that decision; only the database migration is built.
- Scope excludes new business features, changes to legal text, changes to the staff sign-in provider, to the file storage used for uploaded consents, and to the external CRM integration; they must keep working unchanged.
- Fully automated build-and-release pipelines are out of scope; deployment stays an operator-started, documented procedure.
- The first hours after the switch are the highest-risk period, so the real switch is scheduled for a day when staff can test the counter flows immediately afterwards.
- Dependencies: access to the Azure subscription and permission to create and delete the resources involved, a recent copy of production data for rehearsal, and the owner available to approve the cost projection, the hosting decision and the switch date.
