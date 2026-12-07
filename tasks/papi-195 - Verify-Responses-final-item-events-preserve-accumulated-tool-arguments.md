---
id: PAPI-195
title: Verify Responses final item events preserve accumulated tool arguments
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/42a07c13ce492a45bdb3eeb8e536a717b53fc753
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/ai/src/providers/openai-responses-shared.ts
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 195000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable v0.10.3. Outcome: An output-item-done event with empty arguments does not erase function arguments already accumulated from deltas. Pi analogue at e5c4410a5555fec75e1410d86511af48abe0cbdc: packages/ai/src/providers/openai-responses-shared.ts. Evidence limit: No current stream fixture for empty-done argument replacement was inspected; native reasoning replay is separately tracked. Read-only intake; no reproduction/test execution or confirmed Pi defect is claimed. Preserve documented extensibility, Python callers, state, selected provider/account and existing live task ownership.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 An output-item-done event with empty arguments does not erase function arguments already accumulated from deltas.
- [ ] #2 Deterministic stream delta/done fixtures preserve valid JSON arguments, distinguish genuinely empty calls and avoid concatenating complete duplicate argument payloads.
- [ ] #3 Record exact source/fixture evidence and classify already safe, architecture-specific N/A, or demonstrated defect with finite separately reviewable repair scope; do not implement based on source resemblance alone.
<!-- AC:END -->
