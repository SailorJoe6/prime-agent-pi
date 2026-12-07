---
id: PAPI-83
title: Bound completion-aware initial and repeat shell awaits
status: In Design
assignee: []
created_date: '2026-12-07T17:10:00Z'
labels: []
milestone: m-3
dependencies:
  - PAPI-24
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.3
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/efb25e2be62507f8a13a157545d031da213abac9/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/98bf740b001b04e26c15540066bd633f785a07e8
  - PAPI-24
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/prime-agent-runtime/src/rlm/bash.py
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: feature
ordinal: 83000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable v0.10.3 #3828. Done PAPI-24 currently has m-3 metadata but explicitly implements the v0.10.1 opt-in yield_after contract and defers the one-second/repeat-await outcome to separate tracking. No separate task exists. Preserve its Done evidence and legacy Python callers; adapt the later behavior through a compatible selected path rather than mechanically removing yield_after.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 On the supported completion-aware path, a still-running initial await returns within the one-second bound with output so far and the same live handle.
- [ ] #2 Repeated await of that live handle also yields within the bound and final completion remains obtainable without duplicate owner notices.
- [ ] #3 Legacy completion-waiting callers, unavailable-notifier fallback and cancellation retain their supported behavior; any unavoidable public compatibility conflict is brought to Joe.
<!-- AC:END -->
