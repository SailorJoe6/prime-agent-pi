---
id: PAPI-113
title: Recover child answers and release held collection on retirement
status: In Design
assignee: []
created_date: '2026-12-07T17:22:00Z'
labels: []
milestone: m-7
dependencies:
  - PAPI-2
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.6
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/51f4ce239eb087b742ace5b17c0c7548550e8677/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/94435a3d4f726c3c913d42ed5ee3eba30e82688e
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/a0184b5e5b7ede53880a6590afd17f897ef69be4
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/4d583657d93d1e2d8f5ef8193de057cc4284e7dd
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 113000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream boundary: v0.10.5 033eea1705c5ae953fe7cd7a5e7e7c45317e0dfe -> v0.10.6 51f4ce239eb087b742ace5b17c0c7548550e8677. Actual Pi assessment HEAD: e5c4410a5555fec75e1410d86511af48abe0cbdc.

Pi leads: modes/daemon/rlm-children.ts and runtime subagent collection. PAPI-2 prevents orphaned settlement after finalization errors, but does not prove final-answer capture after worker death or held-prompt release.

Check durable answer recovery at worker death, parent completion/list consistency, selected child startup while parent blocks collecting, and held child retirement.

Follow docs/product-contract.md: preserve public v0.9.8 extensibility, Orca/Prime Claw, Python-first execution and existing user state; adapt behavior, not Rust internals. This is research/intake, not completion evidence. No tests or runtime probes ran in this pass.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A child with a persisted final answer retains it in roster and parent notice after worker exit.
- [ ] #2 Blocking collection admits selected child work before parent turn ends; retirement releases held prompt.
<!-- AC:END -->
