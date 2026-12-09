---
id: PAPI-260
title: Budget continuation output from settled usage plus new input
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/c9a5d0a39def5a02b9d2b4525be02a7e14beace5
documentation:
  - doc-5
  - docs/product-contract.md
type: spike
ordinal: 260000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream v0.10.8. Assess the applicable shared request-budget boundary. Upstream fixes overclamping by using settled same-provider/model usage plus estimated unsent delta instead of re-estimating the entire history. No shared clamp in Pi stream.ts is not proof equivalent provider paths are safe. Follow docs/product-contract.md; preserve public v0.9.8 extensibility, Python-first behavior, settings, credentials, sessions, Orca and Prime Claw. Intake only; no Pi defect reproduction or implementation is claimed.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/ai/src/stream.ts:1-59 delegates directly to providers
- packages/ai/src/providers/simple-options.ts:3-8 base output budget

Deduplication / scope boundary:
- PAPI-77 Done covers explicit Completions output limits, not continuation room math
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Offline multi-turn request captures preserve full requested output when provider-reported same-model usage plus unsent delta leaves room, and clamp when the new delta consumes room.
- [ ] #2 Failed/aborted, different-model and stale pre-compaction anchors are excluded; document fallback for missing usage and classify each supported budget path before a bounded repair.
<!-- AC:END -->
