---
id: PAPI-120
title: Bound explicit idle waits and settle headless waits safely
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/f09c6538e8aaec34a8883466c98a9ac3dc6f4cef
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/f4d6df49cc9eb6d349ddd8d904252764451efcd1
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 120000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream boundary: v0.10.5 033eea1705c5ae953fe7cd7a5e7e7c45317e0dfe -> v0.10.6 51f4ce239eb087b742ace5b17c0c7548550e8677. Actual Pi assessment HEAD: e5c4410a5555fec75e1410d86511af48abe0cbdc.

Pi daemon-mode.ts and headless transport are unreviewed large-file leads; upstream closed-channel select arm is Rust-only, but wait permit starvation outcome needs scoped comparison.

Investigate bounded explicit wait_for_idle slices, omitted long waits, cancellation releasing permits, and headless completion under closed auxiliary input. Do not port select mechanics blindly.

Follow docs/product-contract.md: preserve public v0.9.8 extensibility, Orca/Prime Claw, Python-first execution and existing user state; adapt behavior, not Rust internals. This is research/intake, not completion evidence. No tests or runtime probes ran in this pass.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Record Pi applicability separately for headless closed-input and wait permit cases.
- [ ] #2 Explicit abandoned waits release resources while omitted-budget long waits and normal completion still work.
<!-- AC:END -->
