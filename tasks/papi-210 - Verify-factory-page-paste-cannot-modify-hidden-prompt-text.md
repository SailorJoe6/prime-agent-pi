---
id: PAPI-210
title: Verify factory-page paste cannot modify hidden prompt text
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/5a6b64797f49e0e13a6887aa88deb05cf83013fd
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/modes/interactive/components/factory-page.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/modes/interactive/interactive-mode.ts
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 210000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable v0.10.4. Outcome: Pasting while the factory page owns input cannot write into the hidden chat editor. Pi analogue at e5c4410a5555fec75e1410d86511af48abe0cbdc: packages/coding-agent/src/modes/interactive/components/factory-page.ts, packages/coding-agent/src/modes/interactive/interactive-mode.ts. Evidence limit: FactoryPage.handleInput exists, but outer input routing for paste/chunks was not fully traced. Existing PAPI-14 controls do not establish this later repair. Read-only intake; no reproduction/test execution or confirmed Pi defect is claimed. Preserve documented extensibility, Python callers, state, selected provider/account and existing live task ownership.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Pasting while the factory page owns input cannot write into the hidden chat editor.
- [ ] #2 Offline real interactive input routing covers bracketed/multiline paste while factory page is open and checks hidden editor bytes remain unchanged; normal chat paste remains functional.
- [ ] #3 Record exact source/fixture evidence and classify already safe, architecture-specific N/A, or demonstrated defect with finite separately reviewable repair scope; do not implement based on source resemblance alone.
<!-- AC:END -->
