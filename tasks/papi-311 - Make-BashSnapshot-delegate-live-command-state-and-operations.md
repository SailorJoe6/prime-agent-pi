---
id: PAPI-311
title: Make BashSnapshot delegate live command state and operations
status: In Design
assignee: []
created_date: '2026-12-09T17:15:00Z'
labels: []
milestone: m-9
dependencies:
  - PAPI-83
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.8
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/821925f705ce9f20ac8a9d5a0ff1ec834d89d01c/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/3830b648cf548248d56fa7e681f6a09515f67e5b
documentation:
  - doc-5
  - docs/product-contract.md
type: bug
ordinal: 311000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Current Pi BashSnapshot is frozen output/exit_code=None/running=True plus handle. Upstream .8 makes running/exit_code live and delegates poll/tail/kill/await to that handle while output stays a serialization-safe snapshot string. This is distinct from PAPI-83 bound selection and repeat-await behavior.

First stable v0.10.8. Follow docs/product-contract.md; preserve all public v0.9.8 extension/TUI APIs, Python callers, existing settings/credentials/sessions, Orca and Prime Claw. This is backlog intake only, not implementation or publication authority. Validate later with offline deterministic fixtures and explicit RED/GREEN evidence; no tests ran in this audit.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- prime-agent-runtime/src/rlm/bash.py:178-186 BashSnapshot
- prime-agent-runtime/src/rlm/bash.py:BashHandle poll/tail/kill/__await__

Deduplication / scope boundary:
- PAPI-24 Done .1 opt-in snapshots
- PAPI-83 Done .3 bounded initial/repeat handle waits
- PAPI-131 .6 notice consumption, not live snapshot delegation
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A returned snapshot observes running turning false and the final exit code after its same command completes; poll/tail/await/kill delegate to that live handle.
- [ ] #2 Frozen output remains plain serializable text while handle.output() exposes current buffer; finished-result readers preserve exactly-once completion-consumption/withdrawal behavior.
- [ ] #3 Legacy final BashResult, explicit completion-aware bounds, default waits and owned/background cancellation contracts remain unchanged; no implicit persistent-shell mutation.
<!-- AC:END -->
