# Feature Specification: Automatic Deployment to Azure on Merge to Main

**Feature Branch**: `claude/strange-golick-3986bd`
**Created**: 2026-12-17
**Status**: Draft
**Input**: User description: "Create and update the CI so it automatically deploys the latest version to Azure after merge to main"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Merged change reaches production without manual steps (Priority: P1)

As the app owner, when a pull request is merged into `main` and the existing checks pass, I want that exact
version to be built and published to the production app in Azure automatically, so that I no longer have to run
the manual build-and-publish steps from `DEPLOYMENT.md` section 5.11 on my own machine.

**Why this priority**: This is the whole feature. Today every release depends on someone with an admin Azure
session repeating a sequence of commands by hand, which is slow and error-prone.

**Independent Test**: Merge a small, visible change (for example, a text change) into `main`. Without running any
command locally, confirm within the target time that the production address serves the new version and that the
deployment record names the merged commit.

**Acceptance Scenarios**:

1. **Given** a pull request whose checks pass, **When** it is merged into `main`, **Then** the version built from
   that merge commit is published to the production app with no manual action.
2. **Given** a merge into `main` whose tests or lint fail, **When** the pipeline runs, **Then** nothing is
   published and production keeps serving the previous version.
3. **Given** a pull request that is still open, **When** its checks run, **Then** nothing is published to Azure.
4. **Given** a successful deployment, **When** the owner looks at the pipeline run, **Then** it shows which commit
   is now live and the published version is identifiable by that commit.

---

### User Story 2 - A failed deployment leaves production working (Priority: P2)

As the app owner, if the new version fails to start or does not respond after publishing, I want production to
keep (or go back to) the last working version and to be told the deployment failed, so that the counter staff are
never left without the app.

**Why this priority**: The app is used at the counter to collect legally binding consents. An automated release
must never be riskier than the manual one.

**Independent Test**: Simulate a failed post-deployment health check and confirm that the pipeline reports failure
and the live app still answers with the previous version.

**Acceptance Scenarios**:

1. **Given** a published version that does not answer the post-deployment health check, **When** the check fails,
   **Then** the pipeline marks the run as failed and production serves the previous working version.
2. **Given** a failed deployment, **When** the run ends, **Then** the owner is notified through the repository's
   standard failure notification.

---

### User Story 3 - Database changes are applied before the new version goes live (Priority: P3)

As the app owner, when a merged version includes new database migrations, I want them applied before the new
version starts serving, so that the app never runs against a schema it does not expect.

**Why this priority**: Most releases carry no migrations, but when one does, publishing the app before the
schema change would break it. The current manual process already runs migrations first (section 5.11).

**Independent Test**: Merge a version containing a new migration and confirm the migration is recorded as applied
before the new version is serving traffic; merge a version with no new migrations and confirm the migration step
completes without changes.

**Acceptance Scenarios**:

1. **Given** a merged version with a new migration, **When** the pipeline runs, **Then** the migration is applied
   first and the app is updated only if it succeeded.
2. **Given** a migration that fails, **When** the pipeline runs, **Then** the app is not updated and the run fails.
3. **Given** a merged version with no new migrations, **When** the pipeline runs, **Then** the migration step is a
   no-op and deployment continues.

---

### Edge Cases

- Two merges land on `main` in quick succession: deployments run one at a time and the last merged commit is the
  one left live; a deployment in progress is not cut off halfway through a migration.
- The same commit is deployed twice (re-run of a pipeline): the result is the same live version, with no errors.
- Azure is unreachable or the deployment credentials are rejected: the run fails clearly, nothing is changed, and
  production keeps the previous version.
- A merge touches only documentation or specs: the pipeline may still deploy (the result is the same app); it must
  not fail because nothing changed.
- The owner needs to go back to an earlier version: the documented manual rollback (redeploy a previous tagged
  version) still works and is not blocked by the automation.
- The owner starts the operations job by hand (for example `job_run` from `DEPLOYMENT.md` 5.6) while a deployment
  is running: both change the same job, so manual runs MUST wait until no deployment is in progress; the deployment
  guide says so.
- Deployment runs during store hours: accepted, because the update replaces the app without a planned outage; the
  data-copy tools from spec 009 are never run by this pipeline.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The pipeline MUST start a deployment automatically on every push to `main` (which includes every
  merged pull request), and never for pull requests or other branches.
- **FR-002**: The deployment MUST run only after the existing unit test and lint checks for the same commit have
  passed; if any fails, nothing is published.
- **FR-003**: The deployed version MUST be built from the exact merge commit and labelled with that commit's
  identifier, so the live version can always be traced to a commit.
- **FR-004**: The target MUST be the current production app (the container app introduced by spec 009); the
  retired App Service web app MUST NOT be deployed to.
- **FR-005**: Pending database migrations MUST be applied before the app is updated, and the app MUST NOT be
  updated if they fail.
- **FR-006**: After updating, the pipeline MUST check that the app responds (the unauthenticated request returns
  the expected login-protected response) and MUST mark the run failed if it does not.
- **FR-007**: If the post-deployment check fails, or the run stops (timeout or cancellation) after the app was
  updated, production MUST end up serving the version that was live before this release.
- **FR-008**: The pipeline MUST authenticate to Azure without long-lived passwords or keys stored in the
  repository or its settings, using a short-lived, federated identity limited to the `main` branch.
- **FR-009**: The pipeline's Azure identity MUST have only the permissions needed to build and store the image,
  run the migration job and update the production app; no direct database role and no rights over other resource
  groups or role assignments. It can still reach the data indirectly, because it decides what the job and the app
  run and both have database access; the trust boundary is therefore what lands on `main`.
- **FR-010**: Only one deployment MUST run at a time; a newer merge waits for (and does not cancel) a deployment
  already in progress.
- **FR-011**: Each run MUST record which commit was deployed and the outcome, visible in the pipeline run summary.
- **FR-012**: `DEPLOYMENT.md` MUST describe the automatic flow, the one-time Azure setup it needs, and keep the
  manual publish and rollback steps as the fallback.
- **FR-013**: No secret values (keys, connection data, tokens) MUST appear in pipeline logs or summaries.

### Key Entities

- **Release**: one deployment of one merge commit; has a commit identifier, an image label equal to it, a start
  and end time, a migration outcome, a health-check outcome and a final status (succeeded, failed, rolled back).
- **Deployment identity**: the Azure identity the pipeline acts as; trusted only for runs from `main` of this
  repository and scoped to the app's resources.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of merges to `main` with passing checks are live in production without any manual command.
- **SC-002**: In the typical case (no new migrations, no other deployment queued), a merged change is serving in
  production within 15 minutes of the merge.
- **SC-003**: 0 deployments happen from commits whose tests or lint failed, or from unmerged pull requests.
- **SC-004**: When a released version fails its check, production never stops serving a working version, and the
  failed release is reverted within 10 minutes of the update, with no manual intervention.
- **SC-005**: 0 long-lived Azure credentials are stored in the repository or its settings.
- **SC-006**: For any live version, the owner can name the commit it came from in under 1 minute.

## Assumptions

- Spec 009's production switch (T089) is done: production is the container app `azu-ca-consent-np-01` with its
  operations job `azu-caj-consent-ops-np-01`, the shared registry and the PostgreSQL database `consent`; names and
  commands are those in `DEPLOYMENT.md` sections 5.1, 5.5, 5.6 and 5.11.
- There is a single environment (production); no staging environment is created by this feature.
- No manual approval step is wanted: "automatically" means merge alone triggers the release. Branch protection on
  `main` (required review and checks) is the human gate.
- Migrations only add (as stated in `DEPLOYMENT.md` 5.11), so rolling the app back to a previous image never
  requires undoing a migration.
- The repository is hosted on GitHub and its existing CI workflow (`.github/workflows/ci.yml`) is extended rather
  than replaced; its current pull-request checks keep working unchanged.
- The one-time Azure setup (federated identity, role assignments) is done once by the owner with an admin session,
  following steps documented in `DEPLOYMENT.md`; the pipeline does not create or change Azure infrastructure.
- Failure notification uses GitHub's standard notification for failed workflow runs; no extra channel is added.
