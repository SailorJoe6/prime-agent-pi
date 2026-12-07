---
id: PAPI-183
title: Verify Python state notices stay bounded and current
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/e2bcc6add72e91d3a54aec86d160e702f305f269
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/6d4f79f4bb1921bab4aa846fc212aaa7627d6953
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/agent-session.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/compaction/branch-summarization.ts
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 183000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable v0.10.2. Outcome: Repeated namespace updates/compactions keep only a bounded current Python-state notice in model context and exclude stale state rows from branch-summary source. Pi analogue at e5c4410a5555fec75e1410d86511af48abe0cbdc: packages/coding-agent/src/core/agent-session.ts, packages/coding-agent/src/core/compaction/branch-summarization.ts. Evidence limit: No 200-name/4-KiB-equivalent context trace was performed; snapshot safety PAPI-70/72 and transcript paging are different outcomes. Read-only intake; no reproduction/test execution or confirmed Pi defect is claimed. Preserve documented extensibility, Python callers, state, selected provider/account and existing live task ownership.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Repeated namespace updates/compactions keep only a bounded current Python-state notice in model context and exclude stale state rows from branch-summary source.
- [ ] #2 Build a synthetic large namespace and repeated state notices; capture actual model/summary inputs and require omission indication, bounded content and no accumulating stale copies while preserving human-visible stored history.
- [ ] #3 Record exact source/fixture evidence and classify already safe, architecture-specific N/A, or demonstrated defect with finite separately reviewable repair scope; do not implement based on source resemblance alone.
<!-- AC:END -->
