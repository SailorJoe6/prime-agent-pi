---
id: PAPI-223
title: Verify injected custom messages tolerate missing timestamps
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/01c2da80fb943be9467110b503e0ed484768ddbb
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/messages.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/session-manager.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/modes/daemon/daemon-mode.ts
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 223000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable v0.10.4. Outcome: A supported injected custom message without timestamp does not fail the whole turn; truly malformed rows produce bounded redacted diagnostics with session identity. Pi analogue at e5c4410a5555fec75e1410d86511af48abe0cbdc: packages/coding-agent/src/core/messages.ts, packages/coding-agent/src/core/session-manager.ts, packages/coding-agent/src/modes/daemon/daemon-mode.ts. Evidence limit: Pi public custom-message APIs differ from Rust serde structs; absence of a Rust field default does not establish a Pi defect or authorize narrowing extension messages. Read-only intake; no reproduction/test execution or confirmed Pi defect is claimed. Preserve documented extensibility, Python callers, state, selected provider/account and existing live task ownership.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A supported injected custom message without timestamp does not fail the whole turn; truly malformed rows produce bounded redacted diagnostics with session identity.
- [ ] #2 Offline extension/daemon injection covers absent clock, valid clock and malformed data; preserve accepted custom payloads, fill a supported default where needed and avoid secrets/raw content in logs.
- [ ] #3 Record exact source/fixture evidence and classify already safe, architecture-specific N/A, or demonstrated defect with finite separately reviewable repair scope; do not implement based on source resemblance alone.
<!-- AC:END -->
