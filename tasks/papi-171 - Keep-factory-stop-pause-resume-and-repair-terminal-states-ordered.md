---
id: PAPI-171
title: Keep factory stop, pause, resume and repair terminal states ordered
status: In Design
assignee: []
created_date: '2026-12-07T17:23:00Z'
labels: []
milestone: m-7
dependencies:
  - PAPI-63
  - PAPI-64
  - PAPI-144
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.6
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/51f4ce239eb087b742ace5b17c0c7548550e8677/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/223af1e430d472a51f01b762b1ae77d015c04f92
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/45ca05cfbd30d299bef193464ffabbca771c0fbb
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/388dcb5abf947bdcb5f286b0dc2cc3a0129090a0
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 171000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream boundary: v0.10.5 033eea1705c5ae953fe7cd7a5e7e7c45317e0dfe -> v0.10.6 51f4ce239eb087b742ace5b17c0c7548550e8677. Actual Pi assessment HEAD: e5c4410a5555fec75e1410d86511af48abe0cbdc.

Pi runtime/factory.py and PAPI-63/64 related state transitions need full comparison. The .6 baseline contains actual behavioral corrections beyond headline durability.

Check stop during failed spawn/python output check/exit settlement, cancel event recorded, fail-fast owns settling Python calls, resume persists consistent state and defeats stale pause pass, UNVERIFIED pause announces parent, repair ends at actual repair-turn terminal rather than 600s timer, no fixed poll delay/spin for held emit. Do not reopen completed earlier work absent repro.

Follow docs/product-contract.md: preserve public v0.9.8 extensibility, Orca/Prime Claw, Python-first execution and existing user state; adapt behavior, not Rust internals. This is research/intake, not completion evidence. No tests or runtime probes ran in this pass.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Each adversarial transition settles once with correct canceled/paused/resumed status and ownership.
- [ ] #2 No failed spawn leaves stopping forever; repair and holds are driven by actual lifecycle completion.
<!-- AC:END -->
