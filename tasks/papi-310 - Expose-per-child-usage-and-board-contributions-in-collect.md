---
id: PAPI-310
title: Expose per-child usage and board contributions in collect
status: In Design
assignee: []
created_date: '2026-12-09T17:15:00Z'
labels: []
milestone: m-9
dependencies:
  - PAPI-303
  - PAPI-305
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.8
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/821925f705ce9f20ac8a9d5a0ff1ec834d89d01c/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/f54744fb1f07a1bea3bc5ef056ea26e9d7d80cca
documentation:
  - doc-5
  - docs/product-contract.md
type: feature
ordinal: 310000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Add optional tool_uses,duration_ms,input_tokens,output_tokens,cost_usd,board_posts on collect results. Pi has duration/tool_use_count but no new telemetry keys. Preserve old public tool_use_count compatibility rather than mechanically removing it as Rust did; board count depends on the .8 board foundation.

First stable v0.10.8. Follow docs/product-contract.md; preserve all public v0.9.8 extension/TUI APIs, Python callers, existing settings/credentials/sessions, Orca and Prime Claw. This is backlog intake only, not implementation or publication authority. Validate later with offline deterministic fixtures and explicit RED/GREEN evidence; no tests ran in this audit.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- prime-agent-runtime/src/rlm/__init__.py:RLMChildResult and _child_result_from_payload
- packages/coding-agent/src/core/rlm-runtime.ts:RlmChildResult
- packages/coding-agent/src/core/agent-session.ts:child collect telemetry
- prime-agent-runtime/src/rlm/factory.py:tool_use_count consumers

Deduplication / scope boundary:
- PAPI-150 .6 cross-surface aggregate totals, not per-child collect fields
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Child snapshots report observed own tokens (including input cache folds), output, billed cost, tool calls and duration without transcript parsing or descendant double count; unobserved fields remain absent/None.
- [ ] #2 board_posts counts that child’s board posts plus votes from one board snapshot per collect; missing/unreadable board does not fail collect or invent zero for unavailable data.
- [ ] #3 Python accepts old/new payloads, preserves existing public callers and factory tool counters, and session replacement clears stale telemetry before new observations.
<!-- AC:END -->
