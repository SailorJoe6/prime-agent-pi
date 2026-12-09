---
id: PAPI-289
title: Keep quick host-RPC cells inline when a wake is already pending
status: In Design
assignee: []
created_date: '2026-12-09T17:13:00Z'
labels: []
milestone: m-9
dependencies:
  - PAPI-133
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.8
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/821925f705ce9f20ac8a9d5a0ff1ec834d89d01c/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/6b9a053cbd0241e6ef6d3a181c725b308b65b851
documentation:
  - doc-5
  - docs/product-contract.md
type: spike
ordinal: 289000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Upstream raises its pre-existing wake settle window from 250ms to 750ms and fixes a test counting non-waking late cell-done as a waking notice. This is a real responsiveness policy change plus test-only maintenance, not permission to copy a timeout constant. Pi earlier auto-background work is separately PAPI-133; establish analogous loaded quick-read behavior without widening that .6 ticket.

First stable v0.10.8. Follow docs/product-contract.md; preserve all public v0.9.8 extension/TUI APIs, Python callers, existing settings/credentials/sessions, Orca and Prime Claw. This is backlog intake only, not implementation or publication authority. Validate later with offline deterministic fixtures and explicit RED/GREEN evidence; no tests ran in this audit.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/coding-agent/src/core/kernel/repl-manager.ts:execute and background-work tracking
- packages/coding-agent/src/core/agent-session.ts:_admitKernelNotice

Deduplication / scope boundary:
- PAPI-133 (.6 wake detachment foundation, not this .8 settle policy)
- PAPI-111 (.6 inbox lifecycle, not .8 settle policy)
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 With a held wake, a short host-RPC/inbox-read cell that completes inside the released settle allowance returns its own result inline without a redundant completion turn.
- [ ] #2 A genuinely waiting cell still yields promptly and delivers exactly one late terminal outcome; a non-waking completion does not count as new steering.
- [ ] #3 Record the Pi timing/notification mapping and repair only a demonstrated gap; do not use fixed sleeps as readiness.
<!-- AC:END -->
