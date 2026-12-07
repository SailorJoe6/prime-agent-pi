---
id: PAPI-215
title: Verify private session and shell records use owner-only creation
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/b906f9bfd3f0ce733977b3ed2f388442fce7fc8e
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/bash-executor.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/session-manager.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/refinement/refinement.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/prime-agent-runtime/src/rlm/persistent_shell.py
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 215000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable v0.10.4. Outcome: New files holding shell spill output, rewritten transcript/window cache, refinement history, diagnostics and persistent-shell records/output are owner-only on supported Unix platforms. Pi analogue at e5c4410a5555fec75e1410d86511af48abe0cbdc: packages/coding-agent/src/core/bash-executor.ts, packages/coding-agent/src/core/session-manager.ts, packages/coding-agent/src/core/refinement/refinement.ts, prime-agent-runtime/src/rlm/persistent_shell.py. Evidence limit: Paths use several independent writers; some already specify 0600 but no complete named-file-class creation evidence was inspected. Existing files must retain current permissions unless separately authorized. Read-only intake; no reproduction/test execution or confirmed Pi defect is claimed. Preserve documented extensibility, Python callers, state, selected provider/account and existing live task ownership.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 New files holding shell spill output, rewritten transcript/window cache, refinement history, diagnostics and persistent-shell records/output are owner-only on supported Unix platforms.
- [ ] #2 With permissive fixture umask, inspect each named new file class and assert mode 0600; retain bytes/locations and existing-file permissions, and record non-Unix limits.
- [ ] #3 Record exact source/fixture evidence and classify already safe, architecture-specific N/A, or demonstrated defect with finite separately reviewable repair scope; do not implement based on source resemblance alone.
<!-- AC:END -->
