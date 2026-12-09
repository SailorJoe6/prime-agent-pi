---
id: PAPI-233
title: Parse PI_OFFLINE consistently in Pi release and package checks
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/7c321d511dcc03eae964a5e66ab14b5b32c21b33
documentation:
  - doc-5
  - docs/product-contract.md
type: bug
ordinal: 233000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Pi version-check.ts uses raw environment truthiness, so PI_OFFLINE=0/false still suppresses checks and on/whitespace parsing differs. Upstream unifies all sibling readers with trimmed case-insensitive boolean rules. First stable upstream v0.10.8 (821925f705ce9f20ac8a9d5a0ff1ec834d89d01c); keep separate from earlier milestone tasks. Follow docs/product-contract.md; preserve public extensions, Python-first execution, existing settings/credentials/sessions and integrations. Intake only; no reproduction or test execution in this audit.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/coding-agent/src/utils/version-check.ts:145 if (process.env.PI_SKIP_VERSION_CHECK || process.env.PI_OFFLINE)
- Audit sibling PI_OFFLINE readers in catalog/package/auth/telemetry paths without changing unrelated opt-out meanings

Deduplication / scope boundary:
- PAPI-51 Done covers --check behavior, not .8 environment parsing
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 1/true/yes/on (trimmed and case-insensitive) suppress affected network operations.
- [ ] #2 0/false/no/off/empty/unknown do not suppress release checks; unset works normally.
- [ ] #3 Keep PI_SKIP_VERSION_CHECK presence semantics; use Pi feeds, with no installs/restarts/settings writes.
<!-- AC:END -->
