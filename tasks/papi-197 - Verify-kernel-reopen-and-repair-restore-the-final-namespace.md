---
id: PAPI-197
title: Verify kernel reopen and repair restore the final namespace
status: In Design
assignee: []
created_date: '2026-12-07T17:27:00Z'
labels: []
milestone: m-3
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.3
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/efb25e2be62507f8a13a157545d031da213abac9/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/202afe2fcc666c0e67c6285762d27fb3d1ea4e1b
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/f836ab2a5f4136bc39b82f4ebbeece98e617d8b3
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/tools/ipython.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/kernel/repl-manager.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/modes/rpc/rpc-mode.ts
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 197000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable v0.10.3. Outcome: Same-file RPC reopen waits for the replaced kernel snapshot, and a failed discard/rebootstrap can be retried with runtime and selected skill bindings restored. Pi analogue at e5c4410a5555fec75e1410d86511af48abe0cbdc: packages/coding-agent/src/core/tools/ipython.ts, packages/coding-agent/src/core/kernel/repl-manager.ts, packages/coding-agent/src/modes/rpc/rpc-mode.ts. Evidence limit: Pi source has a readyGate and memo clearing; exact cross-path snapshot-before-restore and failed-repair reuse remain unexercised, so these are not established defects. Read-only intake; no reproduction/test execution or confirmed Pi defect is claimed. Preserve documented extensibility, Python callers, state, selected provider/account and existing live task ownership.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Same-file RPC reopen waits for the replaced kernel snapshot, and a failed discard/rebootstrap can be retried with runtime and selected skill bindings restored.
- [ ] #2 Deferred final snapshot/reopen plus failed-repair-then-success fixtures preserve last variable values and usable rlm/bash/skill bindings without starting a bare or permanently memoized failed kernel.
- [ ] #3 Record exact source/fixture evidence and classify already safe, architecture-specific N/A, or demonstrated defect with finite separately reviewable repair scope; do not implement based on source resemblance alone.
<!-- AC:END -->
