---
id: PAPI-195
title: Verify Responses final item events preserve accumulated tool arguments
status: Done
assignee: []
created_date: '2026-12-07T17:27:00Z'
updated_date: '2026-12-11T15:26:00Z'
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
- [x] #1 An output-item-done event with empty arguments does not erase function arguments already accumulated from deltas.
- [x] #2 Deterministic stream delta/done fixtures preserve valid JSON arguments, distinguish genuinely empty calls and avoid concatenating complete duplicate argument payloads.
- [x] #3 Record exact source/fixture evidence and classify already safe, architecture-specific N/A, or demonstrated defect with finite separately reviewable repair scope; do not implement based on source resemblance alone.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Verify the released v0.10.3 behavior (upstream 42a07c13) against Pi's real shared `processResponsesStream` in `packages/ai/test/openai-codex-stream.test.ts`. Use the existing synthetic `ResponseStreamEvent` generator and assistant stream. Cover a function call split into two deltas with an empty `response.output_item.done.item.arguments` and no intervening arguments-done event; a genuinely empty call with no deltas; and repeated complete argument snapshots after the same deltas. Assert parsed final arguments, one finalized tool call with the same identity, expected emitted deltas without duplicated complete JSON, and no leaked scratch state. Use no provider credentials, real tool execution, or live traffic.
2. Prove the empty-final preservation assertion detects an overwrite by temporarily omitting only the existing partial-JSON fallback in the admitted checkout. Preserve the exact negative diff, test and output before restoring the production file byte-for-byte. Run the modified file directly from `packages/ai`, focused ordering cases with seeds 17 and 83, and the project test policy and full check. Stop at the first unexpected failure. Keep production unchanged; do not widen to `function_call_arguments.done` semantics, provider routing, reasoning replay, or other releases.
3. Record the precise source and fixture evidence as already safe, architecture-specific N/A, or demonstrated defect. If a genuine gap appears, report the exact failing event sequence and finite repair scope separately; this spike does not authorize a production repair.
<!-- SECTION:PLAN:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Verified that Pi already preserves accumulated tool arguments when a Responses output-item-done event has empty arguments, matching upstream v0.10.3 commit 42a07c13. Three synthetic cases exercise the real shared parser and assistant event stream: streamed deltas survive an empty final item, a genuinely empty call stays empty, and repeated complete snapshots do not duplicate arguments. The negative control lost the streamed arguments only when the fallback was removed; production was restored byte-for-byte. The modified suite passed 52 tests; seeds 17 and 83 each passed the three focused cases, and test policy and the full repository check passed. Only the regression test was committed and published to main at f0e317882c565ff59ef4b982489a624ab434975d. No production repair, live provider validation, or release qualification is claimed.
<!-- SECTION:FINAL_SUMMARY:END -->
