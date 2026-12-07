---
id: PAPI-129
title: Keep kernel interrupts and bash argument failures actionable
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/c08d903512929878a516595df5d76c2a47336ac3
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/31bd73967d97552a9c13cb6e46bb6b0b061f0dfe
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/32b18d64b1bbf4e457d2e65fa008f9c4db7c683f
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/docs/product-contract.md
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/prime-agent-runtime/src/rlm/repl.py
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 129000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream boundary: v0.10.5 033eea1705c5ae953fe7cd7a5e7e7c45317e0dfe -> v0.10.6 51f4ce239eb087b742ace5b17c0c7548550e8677. Actual Pi assessment HEAD: e5c4410a5555fec75e1410d86511af48abe0cbdc.

Pi prime-agent-runtime/src/rlm/repl.py and bash.py are leads. Full runtime source comparison is incomplete; do not infer Rust-only because Python is shared.

Compare invented bash keywords teaching errors, protocol-frame writes surviving SIGINT, and startup unmask of host-blocked SIGINT. Track final released state: long sleeps are allowed; no obsolete L1 sleep/subprocess decline is requested.

Follow docs/product-contract.md: preserve public v0.9.8 extensibility, Orca/Prime Claw, Python-first execution and existing user state; adapt behavior, not Rust internals. This is research/intake, not completion evidence. No tests or runtime probes ran in this pass.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Invented bash keyword errors teach supported use without corrupting kernel.
- [ ] #2 Interrupts work under inherited blocked mask and never tear protocol framing.
<!-- AC:END -->
