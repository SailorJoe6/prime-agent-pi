---
id: PAPI-298
title: Count Gemini tool-use prompt tokens as billable input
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
ordinal: 298000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Pi Google and Vertex usage maps subtract cache from promptTokenCount but never include toolUsePromptTokenCount. Upstream .8 adds that separate input counter.

First stable v0.10.8. Follow docs/product-contract.md; preserve all public v0.9.8 extension/TUI APIs, Python callers, existing settings/credentials/sessions, Orca and Prime Claw. This is backlog intake only, not implementation or publication authority. Validate later with offline deterministic fixtures and explicit RED/GREEN evidence; no tests ran in this audit.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/ai/src/providers/google.ts:221-232
- packages/ai/src/providers/google-vertex.ts:237-248

Deduplication / scope boundary:
- PAPI-87 SDK request-shape investigation does not cover response accounting
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Usage prompt=70, toolUse=79, candidates=53, thoughts=199,total=401 yields input=149/output=252 and correct input cost.
- [ ] #2 With cached=30, ordinary input=119/cacheRead=30; missing tool-use counter remains compatible on Google and applicable Vertex routes.
<!-- AC:END -->
