---
id: PAPI-296
title: Price Mistral cached prompt tokens at the cache-read rate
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
ordinal: 296000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Pi Mistral currently assigns all promptTokens to input and cacheRead=0. Upstream .8 splits prompt_tokens_details.cached_tokens from prompt input.

First stable v0.10.8. Follow docs/product-contract.md; preserve all public v0.9.8 extension/TUI APIs, Python callers, existing settings/credentials/sessions, Orca and Prime Claw. This is backlog intake only, not implementation or publication authority. Validate later with offline deterministic fixtures and explicit RED/GREEN evidence; no tests ran in this audit.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/ai/src/providers/mistral.ts:306 and subsequent usage assignments
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A scripted Mistral stream with prompt=1029, cached=1024, output=87 records input=5/cacheRead=1024/output=87/total=1116 and distinct-rate cost.
- [ ] #2 Missing cache detail keeps the previous uncached behavior; no provider traffic is needed to qualify serialization/usage conversion.
<!-- AC:END -->
