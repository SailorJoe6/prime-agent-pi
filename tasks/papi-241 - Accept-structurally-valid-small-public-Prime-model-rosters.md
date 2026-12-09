---
id: PAPI-241
title: Accept structurally valid small public Prime model rosters
status: In Design
assignee: []
created_date: '2026-12-09T17:11:00Z'
labels: []
milestone: m-9
dependencies:
  - PAPI-93
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.8
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/821925f705ce9f20ac8a9d5a0ff1ec834d89d01c/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/0eedd75c74598a02d85b325e4be13c5013f6418e
documentation:
  - doc-5
  - docs/product-contract.md
type: bug
ordinal: 241000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Upstream .8 removes the half-compiled-table coverage gate, accepting any valid roster with at least one public served model. Pi still requires half the compiled IDs. This intentionally changes .7 thin-roster behavior: separate .8 task after baseline PAPI-93. First stable upstream v0.10.8 (821925f705ce9f20ac8a9d5a0ff1ec834d89d01c); keep separate from earlier milestone tasks. Follow docs/product-contract.md; preserve public extensions, Python-first execution, existing settings/credentials/sessions and integrations. Intake only; no reproduction or test execution in this audit.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/coding-agent/src/core/prime-inference-model-catalog.ts:39 MIN_CATALOG_COVERAGE=0.5
- packages/coding-agent/src/core/prime-inference-model-catalog.ts:118-120 coveredBundledModels threshold

Deduplication / scope boundary:
- PAPI-93 .7 explicitly rejects thin; do not rewrite it to include later .8 behavior
- PAPI-43 scope grants remain separate
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A valid 1/5/50-public-model roster and an all-new-ID public roster replace last-good catalog without requiring bundled overlap.
- [ ] #2 Empty/missing-data/duplicates/all-malformed/private-only payloads retain last-good public state; preserve explicit private-lane minimum including zero.
- [ ] #3 Account/team boundaries, metadata defaults and model launch/tool eligibility remain intact.
<!-- AC:END -->
