---
id: PAPI-164
title: Verify child spawn from client-owned fileless sessions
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/bbad02bd456fade9f579e8d97eef4b19257428cb
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 164000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream boundary: v0.10.5 033eea1705c5ae953fe7cd7a5e7e7c45317e0dfe -> v0.10.6 51f4ce239eb087b742ace5b17c0c7548550e8677. Actual Pi assessment HEAD: e5c4410a5555fec75e1410d86511af48abe0cbdc.

Upstream explicitly restores TypeScript .9.5 guard. Pi daemon RLM spawn ledger registration path not fully reviewed, so likely baseline support is not a justified exclusion.

Establish --mode acp --no-session parent can spawn child while skipping only absent parent file ledger edge. Preserve resource/ownership bookkeeping; fix only demonstrated gap.

Follow docs/product-contract.md: preserve public v0.9.8 extensibility, Orca/Prime Claw, Python-first execution and existing user state; adapt behavior, not Rust internals. This is research/intake, not completion evidence. No tests or runtime probes ran in this pass.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Fileless ACP parent admits child with working messaging/settlement and no invalid ledger parent.
- [ ] #2 Normal persisted-parent ledger edges remain intact.
<!-- AC:END -->
