---
id: PAPI-301
title: Return collect as soon as any selected child settles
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/b855ead4d3c7083a39670b46c63bb6713446d97e
documentation:
  - doc-5
  - docs/product-contract.md
type: feature
ordinal: 301000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Add wait_any=True to bounded rlm.collect while retaining existing wait-for-all/default nonblocking behavior. Pi Python and host signatures do not accept wait_any. New .8 semantics are not the earlier admission-idle or retired-child recovery work.

First stable v0.10.8. Follow docs/product-contract.md; preserve all public v0.9.8 extension/TUI APIs, Python callers, existing settings/credentials/sessions, Orca and Prime Claw. This is backlog intake only, not implementation or publication authority. Validate later with offline deterministic fixtures and explicit RED/GREEN evidence; no tests ran in this audit.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- prime-agent-runtime/src/rlm/__init__.py:446 collect and namespace method
- packages/coding-agent/src/core/rlm-runtime.ts:436-462
- packages/coding-agent/src/core/agent-session.ts:11404 and child collection

Deduplication / scope boundary:
- PAPI-208 .4 admission-idle safety
- PAPI-113 .6 answer capture/retirement
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Positive-timeout wait_any returns when the first selected child genuinely settles, with all other selected children returned as live snapshots; empty selection returns immediately.
- [ ] #2 Selected-set scope is fixed at entry; deleted target envelopes count as settlement; admission-idle children do not falsely settle; timeout returns snapshots and never steers the parent.
- [ ] #3 Default collect and include_factory_preview remain compatible; daemon/inline paths use a concrete settlement signal without lost wake or worker polling.
<!-- AC:END -->
