---
id: PAPI-229
title: Verify imported RLM keeps existing namespace operations discoverable
status: In Design
assignee: []
created_date: '2026-12-07T17:28:00Z'
labels: []
milestone: m-2
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.2
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/ea9d9602ec0938d9e454e8963107cd85af1565c6/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/9083398b3a1325a7fc942fc17946f144e27ee620
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/prime-agent-runtime/src/rlm/__init__.py
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/prime-agent-runtime/src/rlm/repl.py
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 229000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable v0.10.2. Outcome: After import rlm, existing non-factory namespace calls remain callable and dir(rlm.harness) exposes its supported operations. Pi analogue at e5c4410a5555fec75e1410d86511af48abe0cbdc: prime-agent-runtime/src/rlm/__init__.py, prime-agent-runtime/src/rlm/repl.py. Evidence limit: PAPI-64 already proves imported factory operations; do not duplicate that work. Its finite plan deliberately avoids unrelated namespace porting and the remaining public discovery/call surfaces were not exercised here. Read-only intake; no reproduction/test execution or confirmed Pi defect is claimed. Preserve documented extensibility, Python callers, state, selected provider/account and existing live task ownership.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 After import rlm, existing non-factory namespace calls remain callable and dir(rlm.harness) exposes its supported operations.
- [ ] #2 Offline actual REPL import/call/introspection fixtures cover the existing harness/session/bare runtime operations not already covered by PAPI-64, preserving module/package imports and no new namespace API.
- [ ] #3 Record exact source/fixture evidence and classify already safe, architecture-specific N/A, or demonstrated defect with finite separately reviewable repair scope; do not implement based on source resemblance alone.
<!-- AC:END -->
