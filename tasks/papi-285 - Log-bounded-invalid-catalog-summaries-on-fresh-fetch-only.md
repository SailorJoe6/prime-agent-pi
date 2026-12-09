---
id: PAPI-285
title: Log bounded invalid-catalog summaries on fresh fetch only
status: In Design
assignee: []
created_date: '2026-12-09T17:13:00Z'
labels: []
milestone: m-9
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.8
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/821925f705ce9f20ac8a9d5a0ff1ec834d89d01c/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/726c7d1881236447bb36f2364a4e5696a554fa5c
documentation:
  - doc-5
  - docs/product-contract.md
type: spike
ordinal: 285000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream v0.10.8. Assess .8 provider catalog skip warnings distinct from .2 missing-Prime-spec diagnostics. A fresh parse that skips invalid rows reports skipped/kept/total and bounded sample IDs to persistent daemon log; disk reload, 304 and reparse remain quiet. Follow docs/product-contract.md; preserve public v0.9.8 extensibility, Python-first behavior, settings, credentials, sessions, Orca and Prime Claw. Intake only; no Pi defect reproduction or implementation is claimed.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/coding-agent/src/core/model-registry.ts:619-621 catalog validation and refresh paths
- packages/coding-agent/src/core/model-catalog-cache.ts provider cache
- packages/coding-agent/src/core/model-registry.ts:878-895 refresh loop

Deduplication / scope boundary:
- PAPI-184 In Design earlier .2 missing-spec diagnostics; PAPI-93 .7 served-row retention are distinct
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Offline mixed/all-invalid provider catalog fetches record truthful bounded nonsecret skipped/kept/total plus up to five 128-character sample IDs and keep valid rows usable.
- [ ] #2 A repeated disk load, in-memory reparse or 304 emits no duplicate warning; detached daemon warning remains available in rotating log, including all-invalid fallback.
<!-- AC:END -->
