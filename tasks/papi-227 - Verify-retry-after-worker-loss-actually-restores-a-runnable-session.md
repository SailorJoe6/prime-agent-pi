---
id: PAPI-227
title: Verify retry after worker loss actually restores a runnable session
status: In Design
assignee: []
created_date: '2026-12-07T17:28:00Z'
labels: []
milestone: m-4
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.4
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/8980e66f2f07762d62a6c1d73b347a4cac5275cc/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/981a6401ddb719e9c30c2f79aac27ed83d1bd8ef
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/modes/daemon/daemon-supervisor.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/modes/daemon/daemon-worker-client.ts
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 227000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable v0.10.4. Outcome: Retry after a supported worker connection/crash failure either restores a runnable session or truthfully reports failure, not success with a dead worker. Pi analogue at e5c4410a5555fec75e1410d86511af48abe0cbdc: packages/coding-agent/src/modes/daemon/daemon-supervisor.ts, packages/coding-agent/src/modes/daemon/daemon-worker-client.ts. Evidence limit: The .1 independent-factory-worker N/A cannot be borrowed as a .4 retry disposition. Trace the actual Pi supervisor/worker topology and its supported retry surface before deciding applicability. Read-only intake; no reproduction/test execution or confirmed Pi defect is claimed. Preserve documented extensibility, Python callers, state, selected provider/account and existing live task ownership.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Retry after a supported worker connection/crash failure either restores a runnable session or truthfully reports failure, not success with a dead worker.
- [ ] #2 A benign offline worker-loss fixture observes actual post-retry dispatch and completion; if this Rust per-session-worker mode is absent, document the exact different Pi topology and behavior without adding replacement machinery.
- [ ] #3 Record exact source/fixture evidence and classify already safe, architecture-specific N/A, or demonstrated defect with finite separately reviewable repair scope; do not implement based on source resemblance alone.
<!-- AC:END -->
