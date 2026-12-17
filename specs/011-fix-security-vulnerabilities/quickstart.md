# Quickstart: Verify the Security Fix

Run on the feature branch. Decisions: [research.md](./research.md). Targets: [data-model.md](./data-model.md). What must not change: [contracts/unchanged-interfaces.md](./contracts/unchanged-interfaces.md).

## Prerequisites

- Node ≥ 20; `gh` authenticated (`export GH_TOKEN="$GH_TOKEN_OLD"`)
- A baseline from `main`: bundle size (`du -sh dist`) and consent PDF time

## 1. Install and audit

```bash
npm ci
npm audit
```

Expected: the install builds (`postinstall`); `found 0 vulnerabilities`.

## 2. Versions and removal

```bash
npm ls cross-spawn react-router dompurify minimatch fast-xml-parser --all
npm ls mssql tedious
grep -rn "mssql\|db/tools" server tests DEPLOYMENT.md package.json
```

Expected: every version meets data-model.md; `mssql`/`tedious` are absent; grep finds only the explanatory comments in `server/db/pool.js` and `params.js`.

## 3. Automated checks

```bash
npm test
npx eslint .
npm run build
```

Expected: all 5 remaining unit-test files pass; lint is clean; bundle size within 10 % of the baseline.

## 4. Review findings

Expected: every critical/high finding from the FR-006 review is fixed, with a unit test where the logic is non-trivial; medium/low findings are listed in the PR description.

## 5. Manual browser verification (constitution II)

With `npm start` and PostgreSQL running:

1. Consentimiento Informado end-to-end; PDF with both signatures in under 3 s, on the counter device.
2. Remote signing link opens and completes.
3. Ficha de Ingreso is blocked for a pet with no active consent; the combined consent-and-entry flow works.
4. Ficha de Entrega with a late-pickup surcharge.
5. Deep links and trailing-slash URLs open the right screens; signed-out users are sent to login.
6. Exceed the rate limit → HTTP 429, then recovery.
7. CRM contact sync; ARCO+ export, suppression and revocation.

## 6. After merge

```bash
gh api 'repos/{owner}/{repo}/dependabot/alerts?state=open' --jq length
```

Expected: `0`. Check again 7 days later (SC-001).
