---
id: PAPI-231
title: Verify a closed session cannot repopulate its shell dock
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/596da829e5814c60d992b79d05e30274d3055573
documentation:
  - doc-5
  - docs/product-contract.md
type: spike
ordinal: 231000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Upstream rejects late shell-list replies and stops polling after session_closed until attach. Pi has generation invalidation and terminal-close events, but closed-session plus late inventory response needs boundary proof; persistent shells may intentionally outlive the session, so distinguish active kernel rows from durable shell inventory. First stable upstream v0.10.8 (821925f705ce9f20ac8a9d5a0ff1ec834d89d01c); keep separate from earlier milestone tasks. Follow docs/product-contract.md; preserve public extensions, Python-first execution, existing settings/credentials/sessions and integrations. Intake only; no reproduction or test execution in this audit.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/coding-agent/src/modes/agents-view/persistent-shell-store.ts:97-140 invalidates generations and clears projection
- packages/coding-agent/src/modes/agent-connection/daemon-agent-connection.ts:2342-2364 emits closed
- packages/coding-agent/src/modes/interactive/interactive-mode.ts attached dock refresh

Deduplication / scope boundary:
- PAPI-26 Done: persistent inventory and disconnect invalidation; not proof of this precise session-close race
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Event-controlled session close followed by an old shell-list reply cannot restore current active-session shell counts.
- [ ] #2 A subsequent attach restores inventory for the actual attached identity; genuine durable shells remain separately truthful.
- [ ] #3 Record safe evidence or a finite repair without stopping jobs or changing persistent shell ownership.
<!-- AC:END -->
