---
id: PAPI-279
title: Route quiet inbox arrivals inline and bursts to explicit reads
status: In Design
assignee: []
created_date: '2026-12-09T17:13:00Z'
labels: []
milestone: m-9
dependencies:
  - PAPI-110
  - PAPI-111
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
ordinal: 279000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream v0.10.8. Add .8 frequency-based auto/pull wake routing above durable .6 inbox foundation. Quiet small batches show one/two full items and mark only shown items read; large swarms/bursts keep all content waiting. Burst decision must survive success hold. Follow docs/product-contract.md; preserve public v0.9.8 extensibility, Python-first behavior, settings, credentials, sessions, Orca and Prime Claw. Intake only; no Pi defect reproduction or implementation is claimed.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- Pi has no inbox module; current daemon/runtime direct notice paths remain baseline
- packages/coding-agent/src/core/settings-manager.ts is settings integration surface

Deduplication / scope boundary:
- PAPI-110/111/112 In Design establish .6 inbox foundation/wake/UI, not .8 routing policy
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Controlled clock/arrival fixtures verify auto quiet inline, burst threshold 4 in 5s, swarm threshold 16, explicit pull and global kill-switch, including success-hold outliving burst window.
- [ ] #2 Full agent body remains verbatim; summary-only route requires inbox.read and never marks unseen items read; user steering bypasses inbox and every wake count reflects live durable state.
<!-- AC:END -->
