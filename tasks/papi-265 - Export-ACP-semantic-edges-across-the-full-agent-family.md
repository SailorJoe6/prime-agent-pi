---
id: PAPI-265
title: Export ACP semantic edges across the full agent family
status: In Design
assignee: []
created_date: '2026-12-09T17:12:00Z'
labels: []
milestone: m-9
dependencies:
  - PAPI-23
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.8
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/821925f705ce9f20ac8a9d5a0ff1ec834d89d01c/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/2705daabda058ab90108cc3e10a54dfad3c1111c
documentation:
  - doc-5
  - docs/product-contract.md
type: feature
ordinal: 265000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream v0.10.8. Return Verifiers semantic-edges-v1 metadata on prompt/close including no-session operation and retired descendant ledgers; add X-ACP-Agent-Session-ID correlation to main/summary provider requests. Preserve existing ledger readers. Follow docs/product-contract.md; preserve public v0.9.8 extensibility, Python-first behavior, settings, credentials, sessions, Orca and Prime Claw. Intake only; no Pi defect reproduction or implementation is claimed.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/coding-agent/src/core/semantic-edges.ts:30-34 existing headers and edge type, :118-123 request headers, :420-580 durable fold
- packages/coding-agent/src/modes/acp/acp-mode.ts has no semantic-edges metadata export

Deduplication / scope boundary:
- PAPI-23 Done cancellation recording is foundation, not family export
- PAPI-44 In Design X-PI-Session-Id is a different header/outcome
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Offline prompt/close fixtures export valid deduplicated continuation/compaction-attempt/compaction/call/return/cancel edges across root, child, grandchild and deleted child; failed/abandoned attempts restore pending claims.
- [ ] #2 No-session runs export in-memory events; session header obeys released identifier bounds and request correlation; empty/unavailable optional daemon export degrades safely, and cancellation during export stays cancelled.
<!-- AC:END -->
