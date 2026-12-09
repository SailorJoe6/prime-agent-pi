---
id: PAPI-284
title: Show child outcome separately from explicit reply delivery
status: In Design
assignee: []
created_date: '2026-12-09T17:13:00Z'
labels: []
milestone: m-9
dependencies:
  - PAPI-113
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.8
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/821925f705ce9f20ac8a9d5a0ff1ec834d89d01c/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/c4c605cff1821b42452552f2afb2ac07b804617a
documentation:
  - doc-5
  - docs/product-contract.md
type: feature
ordinal: 284000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream v0.10.8. Agents view should distinguish running, completed with/without final answer, failed even without detail, and cancelled; reply-sent chip is orthogonal. Parent-projected outcome must survive passivation/revival/supervisor registration without blocking cancellation or settle tails. Follow docs/product-contract.md; preserve public v0.9.8 extensibility, Python-first behavior, settings, credentials, sessions, Orca and Prime Claw. Intake only; no Pi defect reproduction or implementation is claimed.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/coding-agent/src/modes/agents-view/agents-view-mode.ts and agents-view-state.ts existing child UI
- packages/coding-agent/src/modes/daemon/daemon-mode.ts (child host/registry integration lead; requires further tracing) existing child registry
- packages/coding-agent/src/modes/daemon/daemon-protocol.ts roster summary

Deduplication / scope boundary:
- PAPI-57 Done progress note is different
- PAPI-113 In Design final-answer recovery after worker death is .6 foundation, not .8 presentation/projection
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Offline roster/UI fixtures show distinct child execution verdict, answer preview, error and explicit reply flag; no reply never hides a pullable answer and missing error detail remains failure.
- [ ] #2 Outcome follows durable child identity through passivation/revival and supervisor restart; ordered coalesced publication retries failures without overwriting new outcome or blocking stop; legacy rows degrade safely with negotiated metadata.
<!-- AC:END -->
