---
id: PAPI-261
title: Keep OAuth recovery independent of ordinary retry budgets
status: In Design
assignee: []
created_date: '2026-12-09T17:12:00Z'
labels: []
milestone: m-9
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.8
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/821925f705ce9f20ac8a9d5a0ff1ec834d89d01c/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/bb5734421f75c7dfbb58302b651633c568426174
documentation:
  - doc-5
  - docs/product-contract.md
type: spike
ordinal: 261000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream v0.10.8. Verify one auth refresh attempt remains available after transient retry/failover and at maxRetries=0. Keep selected provider/account rules; optional failover must remain explicitly authorized. Follow docs/product-contract.md; preserve public v0.9.8 extensibility, Python-first behavior, settings, credentials, sessions, Orca and Prime Claw. Intake only; no Pi defect reproduction or implementation is claimed.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/coding-agent/src/core/agent-session.ts:4956-4964 auth failure enters retry bookkeeping; :13987-14278 auth-stale and retry bookkeeping
- packages/coding-agent/src/core/provider-retry.ts

Deduplication / scope boundary:
- PAPI-86 In Design is rejected-token refresh baseline .4
- PAPI-188 In Design is refresh single-flight .3; neither covers .8 separate retry allowance
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Faux selected-route requests cover 503 then 401, 401 with ordinary retry budget zero, and second 401; one permitted refresh/retry succeeds or stops once without using transient retry allowance.
- [ ] #2 With explicitly enabled failover fixtures, auth recovery is per provider and successful backup completion restores configured primary; retry event attempts remain truthful.
<!-- AC:END -->
