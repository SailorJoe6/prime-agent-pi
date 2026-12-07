---
id: PAPI-221
title: Verify symlink-backed saved sessions persist and stop cleanly
status: In Design
assignee: []
created_date: '2026-12-07T17:27:00Z'
labels: []
milestone: m-4
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.4
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/8980e66f2f07762d62a6c1d73b347a4cac5275cc/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/12a5081aca4248e8651f9f24ee4b01c249de6492
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/session-manager.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/modes/daemon/daemon-mode.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/modes/daemon/worker-recovery-journal.ts
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 221000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable v0.10.4. Outcome: A supported session directory behind a symlink keeps writing all messages after initial creation, and stopping an attached session reports its stop outcome rather than an avoidable connection-loss error. Pi analogue at e5c4410a5555fec75e1410d86511af48abe0cbdc: packages/coding-agent/src/core/session-manager.ts, packages/coding-agent/src/modes/daemon/daemon-mode.ts, packages/coding-agent/src/modes/daemon/worker-recovery-journal.ts. Evidence limit: The upstream commit includes two production daemon fixes amid build/test changes. Pi realpath helpers exist but persistence/attached-stop sequencing was not adjudicated. Read-only intake; no reproduction/test execution or confirmed Pi defect is claimed. Preserve documented extensibility, Python callers, state, selected provider/account and existing live task ownership.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A supported session directory behind a symlink keeps writing all messages after initial creation, and stopping an attached session reports its stop outcome rather than an avoidable connection-loss error.
- [ ] #2 Disposable symlinked catalog/artifact fixtures append multiple messages and drive attached stop through normal client events; verify durable bytes and truthful stop notice without changing stored legacy paths.
- [ ] #3 Record exact source/fixture evidence and classify already safe, architecture-specific N/A, or demonstrated defect with finite separately reviewable repair scope; do not implement based on source resemblance alone.
<!-- AC:END -->
