---
id: PAPI-175
title: Verify saved roster selection and family publication
status: In Design
assignee: []
created_date: '2026-12-07T17:26:00Z'
labels: []
milestone: m-2
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.2
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/ea9d9602ec0938d9e454e8963107cd85af1565c6/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/80a0d9c239f4a45dba0b0f2cc7ba72d4137a8e03
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/fccecd04884d2523564fb1b0447e15e265f62200
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/modes/agents-view/agents-view-mode.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/modes/daemon/daemon-session-list.ts
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 175000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable v0.10.2. Outcome: Returning from switch/new/fork/resume selects the exact session left, including late-loaded rows, and reopening publishes saved passive children before the first relevant roster snapshot. Pi analogue at e5c4410a5555fec75e1410d86511af48abe0cbdc: packages/coding-agent/src/modes/agents-view/agents-view-mode.ts, packages/coding-agent/src/modes/daemon/daemon-session-list.ts. Evidence limit: PAPI-29 scopes New and PAPI-31 pages saved sessions; neither establishes this full reopen/late-publication ordering. Read-only intake; no reproduction/test execution or confirmed Pi defect is claimed. Preserve documented extensibility, Python callers, state, selected provider/account and existing live task ownership.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Returning from switch/new/fork/resume selects the exact session left, including late-loaded rows, and reopening publishes saved passive children before the first relevant roster snapshot.
- [ ] #2 Use delayed catalog/worker-publication fixtures and a disconnected opener; require durable identity selection and no lost passive child without hydrating unrelated kernels.
- [ ] #3 Record exact source/fixture evidence and classify already safe, architecture-specific N/A, or demonstrated defect with finite separately reviewable repair scope; do not implement based on source resemblance alone.
<!-- AC:END -->
