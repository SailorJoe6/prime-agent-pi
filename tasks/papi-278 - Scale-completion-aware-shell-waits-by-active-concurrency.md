---
id: PAPI-278
title: Scale completion-aware shell waits by active concurrency
status: In Design
assignee: []
created_date: '2026-12-09T17:13:00Z'
labels: []
milestone: m-9
dependencies:
  - PAPI-83
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.8
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/821925f705ce9f20ac8a9d5a0ff1ec834d89d01c/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/683254fae550f30751d78c43223cb75d44839747
documentation:
  - doc-5
  - docs/product-contract.md
type: feature
ordinal: 278000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream v0.10.8. Adapt dynamic 30/10/4/2/1-second windows on an explicitly compatible completion-aware path, using authoritative active direct-child plus other live shell count and optional bashAwaitTimeoutMs. Do not silently change legacy unbounded await or explicit yield_after semantics. Follow docs/product-contract.md; preserve public v0.9.8 extensibility, Python-first behavior, settings, credentials, sessions, Orca and Prime Claw. Intake only; no Pi defect reproduction or implementation is claimed.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- prime-agent-runtime/src/rlm/bash.py:44 fixed one-second completion-aware wait, :1014-1025 public compatible opt-ins
- packages/coding-agent/src/core/prompts/rlm.ts shell wait guidance

Deduplication / scope boundary:
- PAPI-83 Done is earlier .3 fixed one-second path; keep .8 policy separate
- PAPI-24 Done legacy await commitment
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Deterministic fixture counts 0-2,3-5,6-11,12-15,16+ active work select 30,10,4,2,1-second bounds, while explicit positive override takes precedence.
- [ ] #2 Same live handle/output and one completion remain available; initial/repeat awaits are consistent, host-count failure does not swallow completion, owned cancellation during count query terminates safely, legacy callers remain supported.
<!-- AC:END -->
