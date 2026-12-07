---
id: PAPI-111
title: Coalesce inbox wakes and keep notice lifecycle honest
status: In Design
assignee: []
created_date: '2026-12-07T17:22:00Z'
labels: []
milestone: m-7
dependencies:
  - PAPI-110
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.6
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/51f4ce239eb087b742ace5b17c0c7548550e8677/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/8bb419631f361946162c7f05fc3d53627cc56068
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/a10c3e2a5e7a1f078fb1cfa53bf7868fa9522eb0
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/52962f4b70aff75028896f9e5625b19c492b7362
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/c0d837731d2d15d979831dc149b39124c1d66929
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/c479055a7bf46132b56faa0c2224de8a1fd068f3
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/d9136242d0a09edf0a41b17d2495f807efd0ed85
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/727a6e795080b7911e87772e8e6f523b8ca1de26
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/0d155791f8e0867118cf3921bc175ce6dd7ffd9b
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/8a148f47752619f19dfd01c8fab8bc2ac6967dd4
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: feature
ordinal: 111000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream boundary: v0.10.5 033eea1705c5ae953fe7cd7a5e7e7c45317e0dfe -> v0.10.6 51f4ce239eb087b742ace5b17c0c7548550e8677. Actual Pi assessment HEAD: e5c4410a5555fec75e1410d86511af48abe0cbdc.

Pi lacks rlm.inbox; direct bash/heartbeat/a2a notices are leads in daemon-mode.ts and runtime. Existing PAPI-24 direct shell delivery is not inbox completion proof.

Route bash/factory/child/heartbeat/agent-message classes into inbox with default-on global kill switch and count-only reminder (0 disables); successful bash has 30s hold, one idle wake per batch, delivered rows mark shown items read. Collecting a finished handle retracts its message and stale wakes durably, including recovered batches. Pause preserves mail; clear removes every waiting agent-message but not unrelated mail; closing/retired identities refuse; unread inbox size alone does not reject agent mail; heartbeat coalesces by live job. User steering remains direct. Update prompts/skills alongside routing.

Follow docs/product-contract.md: preserve public v0.9.8 extensibility, Orca/Prime Claw, Python-first execution and existing user state; adapt behavior, not Rust internals. This is research/intake, not completion evidence. No tests or runtime probes ran in this pass.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Busy/idle delivery coalesces without stale empty wakes or lost/unannounced mail across reads, clear, pause and restart.
- [ ] #2 Collected handles clear their matching completion and snapshots; heartbeat rewrite/pause cannot leave a stale fire.
- [ ] #3 Kill switch and reminder settings are global-only and restore direct route; user input is never inboxed.
<!-- AC:END -->
