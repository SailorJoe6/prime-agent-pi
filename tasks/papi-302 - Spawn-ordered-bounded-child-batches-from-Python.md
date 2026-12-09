---
id: PAPI-302
title: Spawn ordered bounded child batches from Python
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
ordinal: 302000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Expose rlm.spawn_many(specs,max_concurrency=8), preserving input order of admission handles. Pi exposes only individual spawn. Do not change inherited provider selection or launch authority.

First stable v0.10.8. Follow docs/product-contract.md; preserve all public v0.9.8 extension/TUI APIs, Python callers, existing settings/credentials/sessions, Orca and Prime Claw. This is backlog intake only, not implementation or publication authority. Validate later with offline deterministic fixtures and explicit RED/GREEN evidence; no tests ran in this audit.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- prime-agent-runtime/src/rlm/__init__.py:spawn and _RLMNamespace
- packages/coding-agent/src/core/rlm-runtime.ts:spawn handler
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 All spec shapes, allowed kwargs, nonblank unique batch names and positive integer concurrency validate before any child admission.
- [ ] #2 In-flight admissions never exceed the limit, returned handles keep input order, and each child follows existing spawn model/thinking/cwd/kind/provider policy.
- [ ] #3 First admission failure raises and cancels/joins pending admission coroutines so no further children start; already admitted children remain ordinary discoverable owned children, not silently deleted.
<!-- AC:END -->
