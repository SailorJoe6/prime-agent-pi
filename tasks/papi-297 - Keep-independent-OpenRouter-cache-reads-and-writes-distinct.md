---
id: PAPI-297
title: Keep independent OpenRouter cache reads and writes distinct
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/cc84e39a2e2651d5f0009dfd8eaf206143ff0181
documentation:
  - doc-5
  - docs/product-contract.md
type: bug
ordinal: 297000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Pi always subtracts writes from cached_tokens. Upstream .8 only unfolds combined counters when independent shape lacks evidence: independent when cached<writes, or compatible arithmetic plus OpenRouter usage fields cost/is_byok/cost_details. Preserve reported-cost handling as separate PAPI-82 work.

First stable v0.10.8. Follow docs/product-contract.md; preserve all public v0.9.8 extension/TUI APIs, Python callers, existing settings/credentials/sessions, Orca and Prime Claw. This is backlog intake only, not implementation or publication authority. Validate later with offline deterministic fixtures and explicit RED/GREEN evidence; no tests ran in this audit.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/ai/src/providers/openai-completions.ts:1198-1245 parseChunkUsage

Deduplication / scope boundary:
- PAPI-82 In Design (.2 trust compatible reported total cost, not .8 cache-counter interpretation)
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Independent 12000 prompt/4000 cached/7000 writes gives 1000 ordinary/4000 reads/7000 writes; writes-only 194/0/100 leaves 94 ordinary.
- [ ] #2 Folded 11100/11000/7000 gives 100 ordinary/4000 reads/7000 writes; ambiguous 100/10/10 without router markers remains folded (90/0/10).
- [ ] #3 Router-marked 101000/100000/1000 retains independent counters; catalog estimates and positive reported total costs remain internally consistent.
<!-- AC:END -->
