---
id: PAPI-124
title: Make abort outcomes consistent across prompt and automatic compaction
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/fda67368b183f284fdf3a2813c27e7f6d354be04
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/1c126216ea30255748e186f75fa0369f05f634e5
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/324fb57f9928392c4d58e99897cdd76c4be106c2
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 124000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream boundary: v0.10.5 033eea1705c5ae953fe7cd7a5e7e7c45317e0dfe -> v0.10.6 51f4ce239eb087b742ace5b17c0c7548550e8677. Actual Pi assessment HEAD: e5c4410a5555fec75e1410d86511af48abe0cbdc.

Pi core/agent-session.ts, compaction modules and daemon/compact-session-stream.ts are leads. Prior PAPI-75 incomplete provider-stream checks do not cover compaction cancellation.

Compare requested abort vs same-poll ready result; arm abort slot before start event; abort prompt /compact and automatic/overflow compaction before summary commit, but finish/report successful committed compaction if abort arrives after commit.

Follow docs/product-contract.md: preserve public v0.9.8 extensibility, Orca/Prime Claw, Python-first execution and existing user state; adapt behavior, not Rust internals. This is research/intake, not completion evidence. No tests or runtime probes ran in this pass.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Before-commit abort writes no summary and reports cancellation across all entry points.
- [ ] #2 After-commit abort does not suppress success/notice/retry or cause duplicate compaction.
<!-- AC:END -->
