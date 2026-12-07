---
id: PAPI-84
title: Account for auxiliary model calls in session spend
status: In Design
assignee: []
created_date: '2026-12-07T17:10:00Z'
labels: []
milestone: m-3
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.3
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/efb25e2be62507f8a13a157545d031da213abac9/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/a1fdf7be960ef595956f5835b5938c5398ce395d
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/c4d42018379d4da8e522bacb3118e128f90a99f9
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/side-question.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/refinement/refinement.ts
  - PAPI-66
  - PAPI-76
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: bug
ordinal: 84000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable v0.10.3 #3776/#3777. Pi side-question.ts emits answer/status/error but returns no usage; refinement.ts reduces model results to proposals/reviews without a bill. AgentSession consumes these paths without independent auxiliary billing. PAPI-66 groups factory agents and PAPI-76 retains saved deleted-child totals; neither covers these calls. Source evidence supports at least side-question/refinement/review gaps; investigate completed-but-uncommitted summary propagation within this finite outcome before choosing exact repairs.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Synthetic fixed usage from side-question, refinement and review requests reaches the owning session total exactly once without inserting side-thread conversation into the main transcript.
- [ ] #2 Bounded investigation records how billed completed summary work is retained when no summary commits, and fixes only an analogous demonstrated omission; committed summaries and child spend are not double charged.
- [ ] #3 Applicable branch totals, stats, goal and captured telemetry agree on the synthetic charges across compaction/reattach; unbilled cancellation is not assumed charged.
- [ ] #4 Focused offline boundary regressions demonstrate failure when the corresponding production accounting is absent.
<!-- AC:END -->
