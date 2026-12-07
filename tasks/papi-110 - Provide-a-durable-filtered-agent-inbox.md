---
id: PAPI-110
title: Provide a durable filtered agent inbox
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/e7fd2039ac336322e45723003a7da041ec0bcf82
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/c04ef570f82eb03cbc04bbca868da2453cb5e45e
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/1c827205f75a8dc3936f54101a4212b3d8457430
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: feature
ordinal: 110000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream boundary: v0.10.5 033eea1705c5ae953fe7cd7a5e7e7c45317e0dfe -> v0.10.6 51f4ce239eb087b742ace5b17c0c7548550e8677. Actual Pi assessment HEAD: e5c4410a5555fec75e1410d86511af48abe0cbdc.

Pi tree has no inbox module; searched actual daemon/runtime/settings sources contain no inbox surface. No existing native Backlog inbox task found; PAPI-62 is Orca mail, not this feature. Current delivery uses direct notices.

Implement per-session durable machine/agent messages and rlm.inbox.read/count with strict sender/class/arrival-window filters, envelope routing separation, monotonic ids, torn-record replay, journal-before-drain, private writes and visible memory-only degradation. Scope foundation separately from wake/UI policy.

Follow docs/product-contract.md: preserve public v0.9.8 extensibility, Orca/Prime Claw, Python-first execution and existing user state; adapt behavior, not Rust internals. This is research/intake, not completion evidence. No tests or runtime probes ran in this pass.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Filtered reads drain only matching messages; unknown fields fail without draining.
- [ ] #2 Unread messages and monotonic ids survive restart/torn writes; unreadable journal is not overwritten.
- [ ] #3 Persistence failure is explicit and does not lie about durable delivery.
<!-- AC:END -->
