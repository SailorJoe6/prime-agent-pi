---
id: PAPI-192
title: Verify interrupted daemon shutdown retains resumable work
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/d8c60343799d239b14d85afbb4cab6d9b03d5268
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/modes/daemon/worker-recovery-journal.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/modes/daemon/daemon-supervisor.ts
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 192000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable v0.10.3. Outcome: Graceful shutdown interruption, lost shutdown verdict and death mid-stop retain eligible resumable turns, while explicitly cancelled queued input remains parked. Pi analogue at e5c4410a5555fec75e1410d86511af48abe0cbdc: packages/coding-agent/src/modes/daemon/worker-recovery-journal.ts, packages/coding-agent/src/modes/daemon/daemon-supervisor.ts. Evidence limit: Pi has a recovery journal, not the same Rust worker topology. No current crash-boundary trace establishes these named recovery distinctions. Read-only intake; no reproduction/test execution or confirmed Pi defect is claimed. Preserve documented extensibility, Python callers, state, selected provider/account and existing live task ownership.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Graceful shutdown interruption, lost shutdown verdict and death mid-stop retain eligible resumable turns, while explicitly cancelled queued input remains parked.
- [ ] #2 Event-controlled restart fixtures exercise pre/during/post-stop durable checkpoints; only interrupted active work resumes, with no replay of explicit cancellation or duplicate queued delivery.
- [ ] #3 Record exact source/fixture evidence and classify already safe, architecture-specific N/A, or demonstrated defect with finite separately reviewable repair scope; do not implement based on source resemblance alone.
<!-- AC:END -->
