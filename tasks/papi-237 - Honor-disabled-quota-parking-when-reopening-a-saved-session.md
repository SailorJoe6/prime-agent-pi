---
id: PAPI-237
title: Honor disabled quota parking when reopening a saved session
status: In Design
assignee: []
created_date: '2026-12-09T17:11:00Z'
labels: []
milestone: m-9
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.8
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/821925f705ce9f20ac8a9d5a0ff1ec834d89d01c/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/d4b15f20c8b5c8c422a6202be3fb37e38c14a473
documentation:
  - doc-5
  - docs/product-contract.md
type: bug
ordinal: 237000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Pi _restoreQuotaPark scans persisted park entries and calls _restoreQuotaWakeJob without checking current pauseUntilReset. Upstream false opt-out clears a pending wake before recording disabled park, without deleting fired jobs. First stable upstream v0.10.8 (821925f705ce9f20ac8a9d5a0ff1ec834d89d01c); keep separate from earlier milestone tasks. Follow docs/product-contract.md; preserve public extensions, Python-first execution, existing settings/credentials/sessions and integrations. Intake only; no reproduction or test execution in this audit.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/coding-agent/src/core/agent-session.ts:14836-14879 _restoreQuotaPark lacks policy guard

Deduplication / scope boundary:
- PAPI-6 Done retry/park behavior is earlier scope, not .8 restore opt-out
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Reopen a parked fixture with pauseUntilReset=false: no quota-resume job/timer recreated and no automatic resume.
- [ ] #2 Cancel only that pending park wake; retain fired job history and record disabled transition only after no active wake remains.
- [ ] #3 Enabled restore retains one wake and park count across restart; failed cancellation does not falsely record successful clear.
<!-- AC:END -->
