---
id: PAPI-281
title: Stream complete live Python output and rich media over ACP
status: In Design
assignee: []
created_date: '2026-12-09T17:13:00Z'
labels: []
milestone: m-9
dependencies:
  - PAPI-114
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.8
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/821925f705ce9f20ac8a9d5a0ff1ec834d89d01c/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/200aae8019da2e19162a3279817fe9b7853c5289
documentation:
  - doc-5
  - docs/product-contract.md
type: feature
ordinal: 281000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream v0.10.8. ACP tool updates must carry cumulative bounded Python stdout/stderr snapshots, not only last delta; image/video attachments and path/mime/byte metadata must reach host. Foreground update channel closes when cell detaches/returns even if tool retains callback. Follow docs/product-contract.md; preserve public v0.9.8 extensibility, Python-first behavior, settings, credentials, sessions, Orca and Prime Claw. Intake only; no Pi defect reproduction or implementation is claimed.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/coding-agent/src/modes/acp/acp-events.ts:158-187 handles tool start/end, no tool_execution_update case; :94-121 attachment metadata has path/mime/data-derived bytes
- packages/coding-agent/src/core/tools/ipython.ts

Deduplication / scope boundary:
- PAPI-114 In Design adds video model capability but not ACP streaming
- PAPI-133/134 In Design background cells are prerequisite/different scope
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Real offline ACP/kernel fixture emits multiple chunks and verifies growing bounded tool_call_update content plus final image/video payload/metadata without duplicate or stale partial output.
- [ ] #2 Auto-backgrounded cell returns promptly and late retained callback cannot hold prompt settlement or update a finished tool; normal final tool errors/cancellation remain correct.
<!-- AC:END -->
