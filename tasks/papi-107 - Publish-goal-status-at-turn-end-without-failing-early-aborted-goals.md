---
id: PAPI-107
title: Publish goal status at turn end without failing early-aborted goals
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/f02758e3c3c0a85fcc00fdb38d502b75133bad5e
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/6679f881da7e4f70a35ee32fbef9979eac0a2285
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/3d37212d4d7114cdc8d7616af3737bccbe4270e4
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 107000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream boundary: v0.10.5 033eea1705c5ae953fe7cd7a5e7e7c45317e0dfe -> v0.10.6 51f4ce239eb087b742ace5b17c0c7548550e8677. Actual Pi assessment HEAD: e5c4410a5555fec75e1410d86511af48abe0cbdc.

Pi leads: modes/daemon/daemon-mode.ts goal commands/turn finish and core/goal. No full goal-driver comparison was completed.

Check both paused status propagation and Stop before provider start. Apply only observable Pi gaps; do not port Rust driver-lock details.

Follow docs/product-contract.md: preserve public v0.9.8 extensibility, Orca/Prime Claw, Python-first execution and existing user state; adapt behavior, not Rust internals. This is research/intake, not completion evidence. No tests or runtime probes ran in this pass.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A goal change during a turn reaches attached clients at terminal completion.
- [ ] #2 Abort before provider stream leaves an otherwise active goal active rather than failed.
<!-- AC:END -->
