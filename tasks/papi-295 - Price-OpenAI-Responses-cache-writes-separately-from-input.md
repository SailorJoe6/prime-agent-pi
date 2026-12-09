---
id: PAPI-295
title: Price OpenAI Responses cache writes separately from input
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
ordinal: 295000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Pi terminal Responses usage reads cached_tokens but fixes cacheWrite to zero. Upstream .8 also reads input_tokens_details.cache_write_tokens and subtracts both cache buckets from ordinary input.

First stable v0.10.8. Follow docs/product-contract.md; preserve all public v0.9.8 extension/TUI APIs, Python callers, existing settings/credentials/sessions, Orca and Prime Claw. This is backlog intake only, not implementation or publication authority. Validate later with offline deterministic fixtures and explicit RED/GREEN evidence; no tests ran in this audit.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/ai/src/providers/openai-responses-shared.ts:514-526

Deduplication / scope boundary:
- PAPI-82 reported total-cost override is a different outcome
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A response with input=12000, cached=4000, writes=7000 and output=100 produces ordinary input=1000, cacheRead=4000, cacheWrite=7000 and correct total.
- [ ] #2 Distinct catalog cache/input rates price each bucket once; absent cache-write fields retain existing behavior on supported Responses routes.
<!-- AC:END -->
