# Feature Specification: Fix Open Security Vulnerabilities and Dependabot Alerts

**Feature Branch**: `claude/cranky-spence-09f600` (spec 011)

**Created**: 2026-12-15

**Status**: Draft

**Input**: User description: "check all the vulnerabilities and fix them, also the dependabot alerts"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Close all critical and high-severity alerts (Priority: P1)

The maintainer opens the repository's security dashboard and finds 1 critical and 8 high-severity open Dependabot
alerts. They cover the browser side (an HTML-sanitizer bypass used when generating PDFs, and routing issues: prototype
pollution, regular-expression denial of service), the legacy SQL Server driver (an infinite loop triggered by a crafted
server packet), which only the finished SQL Server → PostgreSQL migration tool still uses, and development tooling
(command and argument injection when spawning processes on Windows, and slow glob matching). After this feature none of
them remain open, and the clinic's consent intake, PDF generation and CRM sync behave exactly as before.

**Why this priority**: Critical and high findings are the minimum bar for a safe deployment. The sanitizer and router packages ship to every staff browser, and the critical command-injection alert affects every developer machine that runs the tooling.

**Independent Test**: After the fix, check the security dashboard and a local dependency audit; both report zero critical and zero high findings. Then complete one full Consentimiento Informado flow, generate its PDF, and trigger a CRM contact sync.

**Acceptance Scenarios**:

1. **Given** the 9 critical/high alerts open on 2026-12-15, **When** the fix is merged to the default branch, **Then** the security dashboard shows 0 open critical and 0 open high alerts.
2. **Given** the fixed build, **When** a local dependency audit runs on a fresh install, **Then** it reports 0 critical and 0 high findings.
3. **Given** the fixed build, **When** staff navigate between every screen of the app (including deep links and links with trailing slashes), **Then** every route resolves as before.
4. **Given** the fixed build, **When** staff complete a consent, generate its PDF and sync the contact to the CRM, **Then** each step completes with the same output as before the upgrade.

---

### User Story 2 - Close all medium and low-severity alerts (Priority: P2)

The maintainer clears the remaining 6 medium and 1 low Dependabot alerts: further sanitizer and router edge cases (open redirect, cross-scheme request forgery, script injection in a meta refresh), slow XML parsing in a storage library, and escaping errors in glob matching. Most are not easily reachable in production, but leaving them open keeps the dashboard red and hides new, more serious alerts.

**Why this priority**: These carry lower real-world risk, but closing them gets the repository to a clean state in which any new alert stands out.

**Independent Test**: After the fix, the security dashboard shows no open alerts of any severity and the local audit reports no findings.

**Acceptance Scenarios**:

1. **Given** the 7 medium/low alerts open on 2026-12-15, **When** the fix is merged, **Then** the dashboard shows 0 open alerts of any severity.
2. **Given** the fixed dependency set, **When** the production build and the lint/CI checks run, **Then** all complete with no new errors or warnings.

---

### User Story 3 - Check every other vulnerability source and prove no regression (Priority: P3)

Beyond Dependabot, the maintainer wants confidence that nothing else is open: the local dependency audit, code-scanning,
secret-scanning, and a review of the server's own trust boundaries (authentication, session ownership, uploads, rate
limiting, input validation, secrets handling). Anything critical or high found there is fixed in this feature; anything
lower is recorded for follow-up. They also need evidence that the upgrades broke nothing in the legal and data-integrity
flows.

**Why this priority**: The constitution treats a broken consent flow as a legal failure, not a UX defect. The extra sources are checked so "all vulnerabilities" means all of them, not only what Dependabot reports, but fixing the known alerts comes first.

**Independent Test**: Run each vulnerability source and record its result; walk through the verification checklist (consent, intake, delivery, PDFs with both signatures, rate limiting, CRM sync, ARCO+ rights) on the fixed build and record the outcome.

**Acceptance Scenarios**:

1. **Given** the fixed build, **When** code-scanning and secret-scanning are checked, **Then** each shows 0 open alerts, or every open alert is fixed or carries a written dismissal reason.
2. **Given** the trust-boundary review, **When** it finds a critical or high issue, **Then** that issue is fixed in this feature; lower findings are listed in the PR description.
3. **Given** the fixed build, **When** staff run the Consentimiento Informado, Ficha de Ingreso and Ficha de Entrega flows end-to-end, **Then** all three complete and the consent guard still blocks intake for a pet with no active consent.
4. **Given** the fixed build, **When** the rate limit is exceeded from one address, **Then** the server returns HTTP 429 and recovers after the window expires.

---

### Edge Cases

- What if the only patched version of a package is a new major release? For the legacy SQL Server driver this does not arise: the migration it served is finished (spec 009), so the driver and the migration tool are removed, not upgraded. For any other package, the upgrade must be verified through the affected flows and any breaking change documented.
- What if a vulnerable package is pulled in only by another package that has not yet released a fix? The fixed version must still be forced, or the residual risk recorded with a justified, documented dismissal as a last resort.
- What if a vulnerable package is only used in development tooling and never ships to production? It is still fixed, since developers' machines are in scope. If no fix is possible, the dismissal must state "development only".
- What if new alerts appear between the snapshot and the merge? The feature is not complete until the dashboard is re-checked and any new critical/high alerts are included.
- What if an upgrade changes bundle size by more than 10 %? Per the constitution, the PR description must justify it.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The repository MUST have 0 open Dependabot alerts of any severity after the change is merged, verified against the live security dashboard.
- **FR-002**: Every package named in an open alert on 2026-12-15 MUST resolve to a version at or above its first patched version. These are: `cross-spawn` (≥ 7.1.1), `dompurify` (≥ 3.5.0), `fast-xml-parser` (≥ 5.12.1), `minimatch` (≥ 11.0.8), `react-router` (≥ 7.18.5). The `tedious` alert is closed by removal (FR-012), not by an upgrade.
- **FR-003**: A local dependency audit on a fresh install MUST report 0 findings, including the one it reports beyond Dependabot (`react-router-dom`).
- **FR-004**: Packages that are not direct dependencies MUST be resolved in a way that cannot silently regress to the vulnerable version on a fresh install.
- **FR-005**: Code-scanning and secret-scanning MUST be checked; any open alert MUST be fixed, or dismissed with a written reason.
- **FR-006**: The server's trust boundaries (authentication, session ownership, file uploads, rate limiting, input validation, secrets handling) MUST be reviewed. Critical and high findings MUST be fixed in this feature; medium and low findings MUST be listed in the PR description.
- **FR-007**: All existing user-visible behavior MUST remain unchanged: the Consentimiento Informado, Ficha de Ingreso and Ficha de Entrega flows, the consent guard, dual-signature consent PDFs, remote signing, CRM contact sync, and ARCO+ export, suppression and revocation.
- **FR-008**: Consent PDF generation MUST still complete in under 3 seconds, and the production build MUST succeed with a bundle-size change within the 10 % constitution threshold, or with a justification in the PR.
- **FR-009**: The repository's automated checks (build, lint and security workflows) MUST pass with the fixed dependency set.
- **FR-010**: Any alert that cannot be fixed MUST be dismissed only with a written reason (such as "not reachable" or "development only") and listed in the PR description. The default is to fix, not dismiss.
- **FR-011**: The change MUST be limited to dependency resolution, the fixes required by FR-006, and any minimal code adaptation an upgrade forces. It MUST NOT alter `src/lib/legal.js`, so `LEGAL_VERSION` stays unchanged.
- **FR-012**: The legacy SQL Server driver (`mssql`, and with it `tedious`) MUST be removed from the dependency set,
  together with the finished SQL Server → PostgreSQL migration tool (the copy script, its comparison helper and that
  helper's unit test). The deployment guide MUST no longer tell anyone to run the removed tool; the cut-over history it
  records MAY stay as plain text. The application MUST keep running on PostgreSQL alone, with every remaining test
  passing.

### Key Entities

- **Security alert**: A finding reported by a vulnerability source (Dependabot, local audit, code-scanning, secret-scanning, or manual review). Attributes: source, severity (critical/high/medium/low), affected package or code location, first patched version, state (open/fixed/dismissed).
- **Dependency set**: The resolved collection of direct and transitive packages that the application, server and build tooling run on, pinned for reproducible installs.
- **Verification record**: The evidence, kept with the PR, that every vulnerability source is clean and that the key flows were exercised on the fixed build.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: The security dashboard goes from 16 open Dependabot alerts (1 critical, 8 high, 6 medium, 1 low) to 0, and stays at 0 for 7 days after merge with no regression.
- **SC-002**: The local dependency audit goes from 8 vulnerable packages (1 critical, 5 high, 2 moderate) to 0.
- **SC-003**: 100 % of the verification checklist items pass on the fixed build: three form flows, consent guard, dual-signature PDF, remote signing, rate limiting, CRM sync, and ARCO+ rights.
- **SC-004**: A consent PDF is produced in under 3 seconds, and the constitution's limits still hold: initial page load under 2 seconds and form transitions and signing at 60 fps on counter hardware.
- **SC-005**: Build, lint and security checks succeed on the first CI run after the final commit, with 0 new warnings.
- **SC-006**: Every finding from the trust-boundary review is either fixed (critical/high) or listed with a severity in the PR description (medium/low); none is left unrecorded.

## Assumptions

- The alert list was captured on 2026-12-15: 16 open Dependabot alerts (#49, #50, #52–#65) across 6 packages, and 8 vulnerable packages in the local audit. Code-scanning returned nothing, possibly because it is not enabled (there is no CodeQL workflow); secret-scanning returned 0. GitHub may add or auto-close alerts before merge, so the dashboard at merge time is the source of truth.
- Every open alert has a published patched version, so fixing is possible without removing any capability.
- The SQL Server → PostgreSQL migration (spec 009) is finished, as the user confirmed on 2026-12-15. The legacy SQL Server driver and the migration tool are therefore removed rather than upgraded; nothing else in the application reads from SQL Server. The old SQL Server database itself is retired separately and is out of scope.
- Spec numbering: 011 is the next free number after 001–010. Specs 003 and 006 handled earlier alert rounds; this spec covers only what is open now.
- Verification is manual in a real browser, as required by the constitution, with the PDF check on the counter device (tablet or desktop). Existing automated tests, if any, must still pass.
- The dependency updates are not expected to need changes to the legal text, the data model, or the CRM contract.
