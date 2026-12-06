---
id: PAPI-69
title: Carry outstanding work through split-turn prefix summaries
status: In Design
assignee: []
created_date: '2026-12-06T08:34:00Z'
labels: []
dependencies:
  - PAPI-16
references:
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/8aac8692456c00c01d4e53e60e6d3347a3506559/crates/pa-core/src/session_engine/compaction.rs#L459-L461
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/cef03ad2a17e6138f7373bd0aa0f7b7868e2d5ce/packages/coding-agent/src/core/compaction/compaction.ts#L768-L781
type: bug
ordinal: 69000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Released upstream v0.10.1 asks the dedicated split-turn prefix summary to capture work started in the discarded prefix that is still in flight. Pi asks for Outstanding Work in the history summary, but the separate prefix request omits it and may run without a history request. Close only that gap. Keep PAPI-16 Done and preserve history/update/branch prompts, request routing, token budgeting, and persistence.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The actual split-turn prefix summary request asks for still-running subagents, background bash work, heartbeats, and the active goal started in the discarded prefix, or explicitly `(none)` when nothing qualifies.
- [ ] #2 A deterministic provider-free captured-request regression reaches the default production split-turn path with no history-summary request and distinguishes the missing prompt section from the corrected request.
<!-- AC:END -->
