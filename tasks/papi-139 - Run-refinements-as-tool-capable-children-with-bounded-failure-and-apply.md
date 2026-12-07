---
id: PAPI-139
title: Run refinements as tool-capable children with bounded failure and apply
status: In Design
assignee: []
created_date: '2026-12-07T17:22:00Z'
labels: []
milestone: m-7
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.6
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/51f4ce239eb087b742ace5b17c0c7548550e8677/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/c83ae783a4c3baf575c9220457652f9c4fe6e00e
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/98dfc81a451f8c33796ceeaceaebe27ee5f187c7
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/503f0bf14b41b1e5c4634de254450b004d544d91
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/4b347d96dccc774dbf99dfe8373afe9d461a2c4c
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/79f3dc6fb0bde5533380977812905f6667cd3911
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: feature
ordinal: 139000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream boundary: v0.10.5 033eea1705c5ae953fe7cd7a5e7e7c45317e0dfe -> v0.10.6 51f4ce239eb087b742ace5b17c0c7548550e8677. Actual Pi assessment HEAD: e5c4410a5555fec75e1410d86511af48abe0cbdc.

Pi core/refinement/refinement.ts is a large comparison lead; PAPI-17 suspension and existing serialized-refine tests are not full child-refiner evidence.

Compare existing isolated/model pass then provide full normal-tool refine child as needed. Refine spawn does not consume recursion budget, child death frees slot/fails visibly, output limit keeps precise provider/model error, daemon print exits 1, parent alone applies at next idle boundary (not mid-history). Preserve extension refinement hooks.

Follow docs/product-contract.md: preserve public v0.9.8 extensibility, Orca/Prime Claw, Python-first execution and existing user state; adapt behavior, not Rust internals. This is research/intake, not completion evidence. No tests or runtime probes ran in this pass.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Depth-limit sessions can refine; child can inspect files/history/harness with normal tools.
- [ ] #2 Death/truncation/provider failure emits terminal failure, clears slot and correct print exit.
- [ ] #3 Parent applies only accepted edits at idle boundary and does not let child mutate stores directly.
<!-- AC:END -->
