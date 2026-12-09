---
id: PAPI-314
title: Finish print without waiting for an abandoned background shell
status: In Design
assignee: []
created_date: '2026-12-09T17:15:00Z'
labels: []
milestone: m-9
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.8
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/821925f705ce9f20ac8a9d5a0ff1ec834d89d01c/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/9f78332681e18a9f664ae58642f6e5069b76f6dc
documentation:
  - doc-5
  - docs/product-contract.md
type: bug
ordinal: 314000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Upstream .8 intentionally stops using live background bash as headless quiescence hold, but still holds for live backgrounded cells, queued rows and descendants; exit gracefully reaps the leftover ordinary process group. Pi isSessionActive includes manager.hasBackgroundWork and manager currently defines that as backgroundBashHandles.size>0, so print can wait forever. This does not authorize canceling any live research/user jobs during intake.

First stable v0.10.8. Follow docs/product-contract.md; preserve all public v0.9.8 extension/TUI APIs, Python callers, existing settings/credentials/sessions, Orca and Prime Claw. This is backlog intake only, not implementation or publication authority. Validate later with offline deterministic fixtures and explicit RED/GREEN evidence; no tests ran in this audit.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/coding-agent/src/core/kernel/repl-manager.ts:373-375 hasBackgroundWork
- packages/coding-agent/src/core/agent-session.ts:8006-8017 isSessionActive; waitForRlmQuiescence
- packages/coding-agent/src/modes/print-mode.ts:121,169 disposal

Deduplication / scope boundary:
- PAPI-40 Done .1 descendant wait must remain
- PAPI-120 .6 idle-wait transport cases, not .8 lingering shell policy
- PAPI-135 .6 live cell settlement
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A gated never-ending ordinary background bash handle does not prevent final-answer print exit, and shutdown reaps its owned process group without stopping user-owned persistent shells.
- [ ] #2 Live detached Python cells, delivered queued rows and unfinished descendants still hold completion; a shell finishing while other work holds the run still delivers its wake.
- [ ] #3 Text/JSON outputs and child/retask waits remain correct, with exact new policy documented; preserve durable session/Python state and raise any unavoidable compatibility conflict instead of silently weakening integrations.
<!-- AC:END -->
