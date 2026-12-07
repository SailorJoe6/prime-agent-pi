---
id: PAPI-184
title: Verify catalog omissions produce an actionable model diagnostic
status: In Design
assignee: []
created_date: '2026-12-07T17:27:00Z'
labels: []
milestone: m-2
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.2
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/ea9d9602ec0938d9e454e8963107cd85af1565c6/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/2b2a6b6184453276372985979faf5f6bf5da3b01
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/model-registry.ts
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 184000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable v0.10.2. Outcome: Models omitted because a Prime catalog response has no required specifications are identifiable in diagnostics rather than silently disappearing. Pi analogue at e5c4410a5555fec75e1410d86511af48abe0cbdc: packages/coding-agent/src/core/model-registry.ts. Evidence limit: PAPI-43 handles current grants; PAPI-5 handles Codex selection; neither AC establishes missing-spec diagnostics. Read-only intake; no reproduction/test execution or confirmed Pi defect is claimed. Preserve documented extensibility, Python callers, state, selected provider/account and existing live task ownership. This ticket concerns truthful .2 omission diagnostics, not forcing omission of rows that a supported fallback can construct. The later .7 served-row metadata behavior remains PAPI-93.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Models omitted because a Prime catalog response has no required specifications are identifiable in diagnostics rather than silently disappearing.
- [ ] #2 A synthetic catalog with one valid and one missing-spec row keeps valid selection available and emits bounded nonsecret model identity/reason for the omitted row.
- [ ] #3 Record exact source/fixture evidence and classify already safe, architecture-specific N/A, or demonstrated defect with finite separately reviewable repair scope; do not implement based on source resemblance alone.
<!-- AC:END -->
