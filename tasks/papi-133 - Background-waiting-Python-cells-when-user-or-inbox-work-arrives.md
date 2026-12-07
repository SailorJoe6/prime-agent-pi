---
id: PAPI-133
title: Background waiting Python cells when user or inbox work arrives
status: In Design
assignee: []
created_date: '2026-12-07T17:22:00Z'
labels: []
milestone: m-7
dependencies:
  - PAPI-27
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.6
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/51f4ce239eb087b742ace5b17c0c7548550e8677/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/3085b841d45c3d5cf2ac4cdfb543b12cfa812e5d
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/b0c4359df973051d72ea03dca7c9dd7391900333
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/fcea6c0a3b8c70ed29864175d560284bc59d3fe2
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: feature
ordinal: 133000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream boundary: v0.10.5 033eea1705c5ae953fe7cd7a5e7e7c45317e0dfe -> v0.10.6 51f4ce239eb087b742ace5b17c0c7548550e8677. Actual Pi assessment HEAD: e5c4410a5555fec75e1410d86511af48abe0cbdc.

Pi ipython.ts and runtime/repl.py lack stop_cell surface and only sparse background markers; PAPI-27 In Design targets earlier timeout/interrupt, not final .6 detach-on-wake contract. Full manager/runtime comparison remains.

Adapt final released behavior, not superseded L1/L2 policy: sleeps/long waits allowed, user/inbox wake auto-backgrounds still-running await, completion arrives inbox or direct cell-done (rich output retained), pre-wait wakes retained, host exit gives exactly one cause/partial-output terminal outcome. Keep pythonCellTimeoutMs 0 disabling/larger values honest.

Follow docs/product-contract.md: preserve public v0.9.8 extensibility, Orca/Prime Claw, Python-first execution and existing user state; adapt behavior, not Rust internals. This is research/intake, not completion evidence. No tests or runtime probes ran in this pass.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Waiting cell yields for work without being killed and completion/result stays collectable.
- [ ] #2 Wake-before-wait/near-completion races never detach an answering cell or lose/duplicate terminal outcome.
- [ ] #3 Document exact timeout semantics and how PAPI-27 overlaps before changing it.
<!-- AC:END -->
