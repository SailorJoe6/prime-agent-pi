---
id: PAPI-167
title: Check kernel lifecycle serialization and callback re-entry
status: In Design
assignee: []
created_date: '2026-12-07T17:23:00Z'
labels: []
milestone: m-7
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.6
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/51f4ce239eb087b742ace5b17c0c7548550e8677/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/4de2c1aafa64a0853612e833298325add195a181
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 167000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream boundary: v0.10.5 033eea1705c5ae953fe7cd7a5e7e7c45317e0dfe -> v0.10.6 51f4ce239eb087b742ace5b17c0c7548550e8677. Actual Pi assessment HEAD: e5c4410a5555fec75e1410d86511af48abe0cbdc.

Pi full core/kernel/bootstrap.ts covers environment, not provisioner. core/tools/ipython.ts and kernel/repl-manager.ts are unreviewed lifecycle leads; test/ipython-provisioner.test.ts exists.

Assess unchangelogged released provisioner behavioral invariants: ordered boot/stop/kill/dispose, kill returns after old kernel gone, no progress/restore/unavailable callback under lock, stale generation notices suppressed. Do not require owner-task refactor when existing Pi ordering suffices.

Follow docs/product-contract.md: preserve public v0.9.8 extensibility, Orca/Prime Claw, Python-first execution and existing user state; adapt behavior, not Rust internals. This is research/intake, not completion evidence. No tests or runtime probes ran in this pass.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Record concrete lifecycle/callback applicability with exact Pi source.
- [ ] #2 Re-entrant callbacks and boot-stop/dispose races cannot deadlock or publish stale notices.
<!-- AC:END -->
