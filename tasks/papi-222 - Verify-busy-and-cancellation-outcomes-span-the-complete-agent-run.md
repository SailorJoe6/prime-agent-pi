---
id: PAPI-222
title: Verify busy and cancellation outcomes span the complete agent run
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/9c4a2eeb515f937cb4760de58dd94b076a78e818
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/agent-session.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/modes/interactive/interactive-mode.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/modes/daemon/daemon-protocol.ts
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 222000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable v0.10.4. Outcome: Busy/interrupt handling spans tool/model-turn gaps and pending retry; run closure is balanced and a cancellation racing final delivery cannot rewrite an already committed outcome. Pi analogue at e5c4410a5555fec75e1410d86511af48abe0cbdc: packages/coding-agent/src/core/agent-session.ts, packages/coding-agent/src/modes/interactive/interactive-mode.ts, packages/coding-agent/src/modes/daemon/daemon-protocol.ts. Evidence limit: PAPI-71 preserves ACP cancellation/max_tokens, but TUI run-wide busy, retry event ordering and cancelled-versus-completed daemon terminal delivery remain separately unproven. Read-only intake; no reproduction/test execution or confirmed Pi defect is claimed. Preserve documented extensibility, Python callers, state, selected provider/account and existing live task ownership.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Busy/interrupt handling spans tool/model-turn gaps and pending retry; run closure is balanced and a cancellation racing final delivery cannot rewrite an already committed outcome.
- [ ] #2 Deferred tool/retry/final-event fixtures prove Esc/Ctrl+C can abort between turns, loader stays coherent, ! output is held until completion, pending auto_retry_start precedes failed-attempt end where applicable, and each run closes exactly once with its original outcome.
- [ ] #3 Record exact source/fixture evidence and classify already safe, architecture-specific N/A, or demonstrated defect with finite separately reviewable repair scope; do not implement based on source resemblance alone.
<!-- AC:END -->
