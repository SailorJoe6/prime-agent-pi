---
id: PAPI-238
title: Verify auto-compaction retries TooShort after history grows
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/c8810b8e28094ec4646ac81e7f9f767112b94773
documentation:
  - doc-5
  - docs/product-contract.md
type: spike
ordinal: 238000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Upstream keeps threshold checks armed after TooShort and suppresses unchanged-history duplicates. Pi guards using hasCompactionProgress rather than a Rust outcome latch; verify the same user outcome instead of porting a snapshot cache. First stable upstream v0.10.8 (821925f705ce9f20ac8a9d5a0ff1ec834d89d01c); keep separate from earlier milestone tasks. Follow docs/product-contract.md; preserve public extensions, Python-first execution, existing settings/credentials/sessions and integrations. Intake only; no reproduction or test execution in this audit.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/coding-agent/src/core/agent-session.ts:3926-3957 threshold checks and hasCompactionProgress guard
- packages/coding-agent/src/core/agent-session.ts:9136 skipped-error path

Deduplication / scope boundary:
- PAPI-218 .4 settings propagation differs
- PAPI-124 .6 compaction cancellation differs
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A single run initially too short to compact later grows and successfully compacts without requiring a new prompt/restart.
- [ ] #2 Unchanged history causes no repeated summary call/event noise.
- [ ] #3 Failure/abort and successful compaction preserve continuation and extension session_before_compact behavior.
<!-- AC:END -->
