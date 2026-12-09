---
id: PAPI-253
title: Preserve stream deltas across kind switches and turn close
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/4b610481b7dc96e25022df82a9dde0217ce81e52
documentation:
  - doc-5
  - docs/product-contract.md
type: spike
ordinal: 253000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Upstream coalescer flushed snapshots but lost additive trailing deltas on text/thinking kind changes and normal close. Pi uses a different daemon path; establish exact ACP/TUI delta consumers and event ordering, not a Rust coalescer port. First stable upstream v0.10.8 (821925f705ce9f20ac8a9d5a0ff1ec834d89d01c); keep separate from earlier milestone tasks. Follow docs/product-contract.md; preserve public extensions, Python-first execution, existing settings/credentials/sessions and integrations. Intake only; no reproduction or test execution in this audit.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/coding-agent/src/modes/daemon/daemon-mode.ts stream event relay
- packages/coding-agent/src/modes/acp/acp-mode.ts event mapping
- packages/ai/src/utils/event-stream.ts stream ordering

Deduplication / scope boundary:
- PAPI-105 .6 shared completions chunk ordering differs
- PAPI-106 .6 reasoning type/index identity differs
- PAPI-88 In Progress protected; do not touch
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Burst thinking/text deltas through daemon→ACP/TUI equal full settled content across same-kind coalescing, kind switches and normal turn close.
- [ ] #2 Final pending delta precedes settle; aborted/suppressed turns emit no stale post-settle data.
- [ ] #3 Record existing-safe evidence or concrete finite repair with provider-free deferred stream fixtures.
<!-- AC:END -->
