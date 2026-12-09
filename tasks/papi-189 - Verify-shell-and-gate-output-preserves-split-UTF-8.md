---
id: PAPI-189
title: Verify shell and gate output preserves split UTF-8
status: In Planning
assignee: []
created_date: '2026-12-07T17:27:00Z'
updated_date: '2026-12-09T14:14:00Z'
labels: []
milestone: m-3
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.3
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/efb25e2be62507f8a13a157545d031da213abac9/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/a414c1fc4088528d89bfe01fb2170975cb0de803
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/bash-executor.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/autonomous.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/prime-agent-runtime/src/rlm/bash.py
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 189000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable v0.10.3. Outcome: Shell and autonomous-gate output retains multibyte characters split across reads and applies output caps without invalid text or panic. Pi analogue at e5c4410a5555fec75e1410d86511af48abe0cbdc: packages/coding-agent/src/core/bash-executor.ts, packages/coding-agent/src/core/autonomous.ts, prime-agent-runtime/src/rlm/bash.py. Evidence limit: Current use of stream decoders/caps has not been compared at chunk boundaries; Rust string slicing is not automatically a TS defect. Read-only intake; no reproduction/test execution or confirmed Pi defect is claimed. Preserve documented extensibility, Python callers, state, selected provider/account and existing live task ownership.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Shell and autonomous-gate output retains multibyte characters split across reads and applies output caps without invalid text or panic.
- [ ] #2 Feed deterministic split codepoints and cap-boundary chunks through actual output converters, including combined stdout/stderr and truncated output, without timers or live commands beyond benign fixtures.
- [ ] #3 Record exact source/fixture evidence and classify already safe, architecture-specific N/A, or demonstrated defect with finite separately reviewable repair scope; do not implement based on source resemblance alone.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Anchor the comparison to released upstream v0.10.3 (`efb25e2be62507f8a13a157545d031da213abac9`, #3765 `a414c1fc4088528d89bfe01fb2170975cb0de803`) and the verified Pi implementation base. In the ordinary direct worktree, establish offline baselines before changing production. Use controlled pipe chunks and explicit stream/child settlement at the real converters, not shell timing or a duplicate decoder.
2. Exercise built-in TypeScript !/!! and the model bash tool with split UTF-8 on a single pipe and interleaved stdout/stderr. Observe delivered updates and final text, including trailing decoder state, with existing spill/tail/cancellation coverage as controls. Include a Python `bash()` merged-stream control in the runtime suite; distinguish read-split correctness from truncation policy or genuinely malformed source bytes.
3. Exercise actual gate capture and result formatting with split multibyte input and astral characters at the per-pipe and combined cap boundaries. Check valid text, the cap and truncation marker, stdout/stderr formatting, and continued pipe drain through settlement. A Rust panic is not evidence of a Pi defect.
4. Record exact source and fixture results per path: already safe, architecture-specific N/A, or demonstrated defect. Under the existing direct authority, repair only reproduced in-scope defects. Keep `BashOperations` and its custom callers compatible; preserve text ordering where defined, spill/tail, gate marker, draining and cancellation behavior. No broader retention-policy or Rust-internals port.
5. Rerun changed suites directly from their package environments offline, with a second shuffle seed for ordering-sensitive TypeScript coverage, and run `npm run check` for code edits. Add a coding-agent changelog fragment for any user-visible fix. Publish the exact source candidate and evidence for independent review before integration; do not claim release or full parity qualification.
<!-- SECTION:PLAN:END -->
