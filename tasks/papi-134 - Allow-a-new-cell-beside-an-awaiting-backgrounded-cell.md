---
id: PAPI-134
title: Allow a new cell beside an awaiting backgrounded cell
status: In Design
assignee: []
created_date: '2026-12-07T17:22:00Z'
labels: []
milestone: m-7
dependencies:
  - PAPI-133
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.6
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/51f4ce239eb087b742ace5b17c0c7548550e8677/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/e44e9ae9dff2f6c410e84edb4a7dce2dea610d54
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/bbcaa2d796884773b008811f5758188d065205c6
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: feature
ordinal: 134000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream boundary: v0.10.5 033eea1705c5ae953fe7cd7a5e7e7c45317e0dfe -> v0.10.6 51f4ce239eb087b742ace5b17c0c7548550e8677. Actual Pi assessment HEAD: e5c4410a5555fec75e1410d86511af48abe0cbdc.

Pi core/tools/ipython.ts and kernel/repl-manager.ts are adaptation leads; stop_cell absent from current ipython source. Preserve ipython tool public name and callers while adding optional controls.

Run new cell while backgrounded cell awaits; refuse synchronous kernel holder with its identity; targeted stop_cell stops holder before executing new code and explains kernel restart/state loss if interrupt ignored. Recommend asyncio.sleep, not forced prohibition of time.sleep.

Follow docs/product-contract.md: preserve public v0.9.8 extensibility, Orca/Prime Claw, Python-first execution and existing user state; adapt behavior, not Rust internals. This is research/intake, not completion evidence. No tests or runtime probes ran in this pass.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Concurrent awaiting cells work; synchronous holder refusal identifies exact cell.
- [ ] #2 Targeted stop affects only specified holder, then runs requested cell or reports honest recovery/state loss.
<!-- AC:END -->
