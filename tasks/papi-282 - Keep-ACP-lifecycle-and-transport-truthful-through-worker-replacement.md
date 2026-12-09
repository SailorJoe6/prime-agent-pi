---
id: PAPI-282
title: Keep ACP lifecycle and transport truthful through worker replacement
status: In Design
assignee: []
created_date: '2026-12-09T17:13:00Z'
labels: []
milestone: m-9
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.8
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/821925f705ce9f20ac8a9d5a0ff1ec834d89d01c/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/200aae8019da2e19162a3279817fe9b7853c5289
documentation:
  - doc-5
  - docs/product-contract.md
type: spike
ordinal: 282000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream v0.10.8. Verify continuation/goal/subagent failures surface as ACP errors; rehost waits for new attach and filters stale IDs; release inherited input pauses before new-session reply; stdout sink closure cannot be ignored. Preserve existing TS behavior where already safe. Follow docs/product-contract.md; preserve public v0.9.8 extensibility, Python-first behavior, settings, credentials, sessions, Orca and Prime Claw. Intake only; no Pi defect reproduction or implementation is claimed.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/coding-agent/src/modes/acp/acp-mode.ts:189-358 producer state, :731-779 terminal quiescence, :850-900 admission and event stream, :1004-1154 prompt failure handling
- packages/coding-agent/src/modes/agent-connection/daemon-agent-connection.ts

Deduplication / scope boundary:
- PAPI-39 Done error categories, PAPI-37/38 In Design earlier load/job capabilities are not full .8 lifecycle matrix
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Event-gated ACP fixtures fail a goal/subagent continuation after initial prompt and receive structured error rather than end_turn; cancel/close remain ordered with no lost wake.
- [ ] #2 Rehost during new/load/prompt uses only replacement worker after attach, drops stale events, refreshes model/thinking configuration and releases input pause before accepting next prompt.
- [ ] #3 Closed output stream makes publication/connection fail visibly without false response success or stranded ownership; record already-safe versus demonstrated defect by path before bounded repair.
<!-- AC:END -->
