---
id: PAPI-290
title: Show when queued input is suspended and how to resume it
status: In Design
assignee: []
created_date: '2026-12-09T17:14:00Z'
labels: []
milestone: m-9
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.8
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/821925f705ce9f20ac8a9d5a0ff1ec834d89d01c/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/6a9981ad9266fe25050ce8ee984b374290553c39
documentation:
  - doc-5
  - docs/product-contract.md
type: feature
ordinal: 290000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Expose the effective idle queue-suspension state after abort/manual compact in connection/state/action snapshots and render a visible resume hint. Pi has an internal suspension getter but no queuedInputSuspended projection. Do not advertise follow-up keys that are unbound.

First stable v0.10.8. Follow docs/product-contract.md; preserve all public v0.9.8 extension/TUI APIs, Python callers, existing settings/credentials/sessions, Orca and Prime Claw. This is backlog intake only, not implementation or publication authority. Validate later with offline deterministic fixtures and explicit RED/GREEN evidence; no tests ran in this audit.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/coding-agent/src/core/agent-session.ts:8002-8004 isQueuedWorkSuspended; 8020 getSessionActionSnapshot
- packages/coding-agent/src/modes/daemon/daemon-protocol.ts
- packages/coding-agent/src/modes/interactive/interactive-mode.ts

Deduplication / scope boundary:
- PAPI-124 (.6 compaction abort, distinct from suspension observability)
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 After abort or manual compact leaves an idle suspended session, state/attach and live action updates expose suspension and the TUI shows a resume hint even with an empty queue.
- [ ] #2 Following up/resuming clears the hint; busy state does not falsely report the idle prompt gate; reconnect reconstructs it.
- [ ] #3 Use configured follow-up key labels or key-neutral text when unbound; classify and capability-gate any new daemon fields without blocking old-daemon startup.
<!-- AC:END -->
