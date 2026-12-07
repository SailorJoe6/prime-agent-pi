---
id: PAPI-92
title: Verify refinement writes reach the intended harness digest
status: In Design
assignee: []
created_date: '2026-12-07T17:10:00Z'
labels: []
milestone: m-5
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.5
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/033eea1705c5ae953fe7cd7a5e7e7c45317e0dfe/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/7995c17f0d6277d7f31f5f9cff6315beb06d07fc
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/refinement/refinement.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/agent-session.ts
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 92000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable .5 #4082. Pi refinement.ts already defines global agent-dir/harness and local session-artifact-dir/harness helpers, unlike the repaired Rust orphan paths. Determine exact daemon/print/RPC route binding before asserting any analogous storage bug.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Harmless fixture entries written through supported daemon, print/JSON and RPC refinement paths appear in the intended subsequent local/global digest.
- [ ] #2 Custom session-dir and two-session fixtures establish local isolation and intended shared global state.
- [ ] #3 Record exact write/read path evidence and propose only demonstrated route repairs; preserve legacy files and do not migrate or modify real user harness state.
<!-- AC:END -->
