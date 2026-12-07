---
id: PAPI-131
title: Teach every degraded shell wait and retract consumed completions
status: In Design
assignee: []
created_date: '2026-12-07T17:22:00Z'
labels: []
milestone: m-7
dependencies:
  - PAPI-24
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.6
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/51f4ce239eb087b742ace5b17c0c7548550e8677/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/727a6e795080b7911e87772e8e6f523b8ca1de26
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/14c9b69306120c0d1fdc08c61856c8065aef9a89
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/ea103f36f4724728a2686d1210933665cc6f1d4e
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/cf91e5d2df35770a34ff9bcbea8a2f169bc759d2
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/c95d65c41c1d67a40e9555766c070bf029d65351
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 131000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream boundary: v0.10.5 033eea1705c5ae953fe7cd7a5e7e7c45317e0dfe -> v0.10.6 51f4ce239eb087b742ace5b17c0c7548550e8677. Actual Pi assessment HEAD: e5c4410a5555fec75e1410d86511af48abe0cbdc.

Pi PAPI-24 Done provides yield snapshots/direct completion. runtime/bash.py and repl.py plus daemon consumed-sink are full-comparison leads; existing feature does not prove .6 cross-cell reads or no-three-warning limit.

Ensure finished result reads in any live cell/task retract matching notices; no-live-cell reads retain wake; every degraded own await includes pid/elapsed/snapshot and end-turn directive; own-handle completion resolves await rather than detaching it.

Follow docs/product-contract.md: preserve public v0.9.8 extensibility, Orca/Prime Claw, Python-first execution and existing user state; adapt behavior, not Rust internals. This is research/intake, not completion evidence. No tests or runtime probes ran in this pass.

Final stable state removes the intermediate [waiting] keepalive in #4167; do not add it. #4109 is provenance of that superseded intermediate change, not a new requirement.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Repeated snapshots remain actionable and elapsed grows; result read retracts notices exactly under released live-cell policy.
- [ ] #2 A cell awaiting its own handle gets final result without self-completion wake interrupt.
<!-- AC:END -->
