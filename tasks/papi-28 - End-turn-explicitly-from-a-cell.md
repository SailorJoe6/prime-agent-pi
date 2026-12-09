---
id: PAPI-28
title: End turn explicitly from a cell
status: Done
assignee: []
created_date: '2026-11-22T22:18:00Z'
updated_date: '2026-12-09T04:49:00Z'
labels: []
milestone: m-3
dependencies: []
references:
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/74591cddef28d11249c3171112114fc4755375d7
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/6cd28f90e2391441850485c94b3ff099f579ef7a/packages/agent/src/agent-loop.ts
documentation:
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/dfba53a40c277c8341930024b014ffbdaf7e1e68/docs/upstream-feature-inventory.md#python-shell-and-durable-session-control
type: feature
ordinal: 28000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
v0.10.3 end-turn from a cell, kernel tool and agent-loop batches. Public extension batch semantics must survive; escalate a real conflict. Preserve existing Python callers, session IDs and legacy records; negotiate optional daemon features.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Marked cell confirms end with no extra model reply.
- [x] #2 Sibling work in same batch completes, then turn stops.
- [x] #3 Ordinary/extension results do not accidentally end the turn.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
## Outcome and scope
Adapt released upstream v0.10.3 `74591cddef28d11249c3171112114fc4755375d7` (#3830) to Pi’s TypeScript/Python session path. A successful `await rlm.end_turn()` confirms the end in the cell result, lets the rest of the allocated batch settle, then ends the current run without a synthetic assistant reply or self-wake. The cell is not interrupted; normal output and already-running background jobs keep their existing behavior. Preserve all three criteria and the public extension contract, including `terminate` on results and `tool_result` hooks. No PAPI-27 timeout, PAPI-83 waits, or new background execution policy.

## Implementation approach
1. Expose an async helper through both the Python module and the cell-facing `_RLMNamespace`, using the existing host-request envelope. In `ReplKernelManager`, attribute the request at dispatch to the current live, unsettled user tool cell, not to the last cell’s source or a future execution. Use the existing request ownership and settlement path to carry an optional in-memory mark; no active eligible cell or unsupported host must return a clear error. Keep bootstrap, snapshot and raw callers on their existing paths. An error/abort is not a successful turn-end confirmation; a late or repeated request must not affect a later execution.
2. In the built-in `ipython` path, append a short confirmation to a successfully marked result without replacing output, media, or existing details. Carry the stop decision to `packages/agent/src/agent-loop.ts` via a private, runtime-only signal from the genuine built-in execution, separate from text, public `details`, tool names and public `terminate`. A possible implementation is private result identity captured before `afterToolCall` reconstructs the result; preserve hook invocation and result transforms, and do not consume an erroneous or interrupted result as a successful end. Do not globally change `shouldTerminateToolBatch` from `every` to `some`: mixed public results currently continue, and all-true public results stop. In both dispatch paths, finish and emit sibling results in existing order, preserve cancellation and post-turn bookkeeping, then end the marked run before another model request. Do not drain and discard queued user/host work or change its existing scheduling policy. Check actual wrapper, hook and session queue paths before settling the technique.
3. Keep IDs and persisted transcript schemas unchanged. Verify that replay of a turn ending in tool results followed by a new user message keeps the matching call IDs and that inline/headless output and child collection still find existing assistant text when the batch has no trailing assistant reply. Fix only a demonstrated affected selection or adapter; do not port unrelated Rust Bedrock conversion code wholesale. Keep the signal server-local if the daemon uses the same agent loop; no new startup requirement. If a daemon wire change proves necessary, classify it, gate optional behavior through negotiated capabilities, and update schema/maps and both mixed-version tests under repository policy.

## Evidence and documentation
Use existing Python runtime, kernel/tool and agent-loop suites plus a real-kernel offline faux-provider session in the coding-agent harness. Prove one provider response for a marked cell, all allocated sibling results before turn end, and no re-entry from an ordinary cell or extension result with lookalike text/details/`terminate`. Keep controls for mixed/all-true public termination, hook replacement, unsupported/no-active host request, failed or aborted cell, and the next normal prompt/replay. Exercise current headless answer selection where affected. Use event-driven fixtures and existing scoped cleanup, run modified modules directly in their project environments, show material RED/restored GREEN, run relevant ordering suites with shuffle seeds, and run `npm run check:test-policy` and `npm run check`. Update existing RLM guidance and the appropriate changelog fragments. Record actual evidence and any genuine compatibility conflict in this ticket; implementation details are revisable, not extra acceptance criteria. No tests or code changes are required to publish this plan.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Review of candidate `89ec491f50268853c647e18357c83ab5add4a6f1` (base `fe5c8d6a9d07e5f2a330c0162bb85c09ccfa9ae8`) found three material gaps by source inspection, not independent test reproduction. The original candidate and its validation remain in history.

1. Threshold compaction can restart a marked terminal batch. Preserve compaction and independent queued work, but do not request an automatic model continuation for that marked batch.
2. Bind the end request to the originating live Python cell. A completed cell cannot mark another cell; ordinary background work stays unchanged.
3. Remove the marker from the public agent and extension namespace. Keep the internal built-in path and public mixed/all-true terminate semantics.

The same direct-work branch will receive scoped repairs and offline regression evidence. No merge or status promotion is authorized by this review.

Source closeout: merged to verified canonical `main` at `f19ed62394185a9a9d457491b7d6cb92c4d4f430` from `fe5c8d6a9d07e5f2a330c0162bb85c09ccfa9ae8`. Exact tree `635160410b8f34990d880872f5ce7ac4dca21b45` equals independently accepted candidate `0d1d0fb67243bceed01933e9ee0a90586a9d8392`; the final empty commit carries `Legacy-Publication: skip`. No release, installation, restart or cleanup.

All three criteria were verified offline: the built-in Python mark stops without an extra reply; siblings finish before the turn ends and result IDs survive replay; ordinary extension mixed/all-true behavior is unchanged and the private marker is absent from the public namespace. Headless output, origin mismatch and threshold compaction with and without an active goal were tested. The controls caught the expected failures before the fixes. Owner validation: 40 agent-loop, 120 session and 3 tagged real-kernel tests each direct and seeds 17/41 for the previous repair; final compaction delta 56 ordinary and 2 tagged real-kernel tests each direct and seeds 17/41; print-mode 27 on the preceding tree; final `npm run check` passed. No post-merge rerun or release qualification claim. No exact-head GitHub Actions run was visible at the closeout lookup.
<!-- SECTION:NOTES:END -->
