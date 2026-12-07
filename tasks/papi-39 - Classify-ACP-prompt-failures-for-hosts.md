---
id: PAPI-39
title: Classify ACP prompt failures for hosts
status: Ready for Merge
assignee: []
created_date: '2026-11-22T22:19:00Z'
updated_date: '2026-12-07T00:30:00Z'
labels: []
milestone: m-2
dependencies: []
references:
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/07ae06883e6c765bed08952811247565d589f018
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/6cd28f90e2391441850485c94b3ff099f579ef7a/packages/coding-agent/src/modes/acp/acp-stop-reason.ts
  - PAPI-1
documentation:
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/dfba53a40c277c8341930024b014ffbdaf7e1e68/docs/upstream-feature-inventory.md#python-shell-and-durable-session-control
  - docs/upstream-feature-inventory.md
modified_files:
  - docs/upstream-feature-inventory.md
  - packages/coding-agent/src/modes/acp/acp-mode.ts
  - packages/coding-agent/test/suite/acp-features.test.ts
  - packages/coding-agent/.changes/papi-39-acp-prompt-failures.md
type: feature
ordinal: 39000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
v0.10.2 retryable transport errors. ACP error responses. No automatic retry or provider change. Mixed upstream bug/new client-visible fields: reference TASK-1 without duplicating a repair task. Report the fine error category separately from kind, advisory retryable and details.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A synthetic exhausted connection failure returns structured transport kind and advisory retryability.
- [x] #2 A harness fault is distinguishable and not labeled retryable transport.
- [x] #3 Existing error details remain available.
- [x] #4 Offline failed-prompt responses for a connection reset and a request timeout both report kind=model_transport and retryable=true; category is network versus timeout, respectively, and the original details remain available. Neither response triggers a retry.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Adapt released upstream v0.10.2 (`ea9d9602e`, change `07ae06883`) at the ACP `session/prompt` error boundary. In `packages/coding-agent/src/modes/acp/acp-mode.ts` (plus a small ACP-local helper if useful), preserve the provenance of the current turn’s failed assistant result through both the initial read and lifecycle reconciliation. Add `kind`, `category`, and advisory `retryable` alongside the existing ACP internal error code/message and `details`. Use the SDK’s structured error path; do not change the Pi daemon protocol, extension API, or public stop reasons.
2. For exhausted model connection failures, classify a connection reset as `kind=model_transport`, `category=network`, `retryable=true`, and a request timeout as `kind=model_transport`, `category=timeout`, `retryable=true`. Match the forms Pi actually emits; do not confuse an HTTP status, admission/worker/snapshot/publish fault, or unknown outcome with a known model connection failure. Harness and unrecognized failures stay non-retryable. Keep existing cancellation, settlement, and prior-turn isolation. Do not add a retry or switch providers.
3. Extend offline ACP client tests in `packages/coding-agent/test/suite/acp-features.test.ts` using the faux provider. Assert serialized fields and original details for reset and timeout, a harness fault (even if its text looks like transport), and one model invocation per exhausted prompt. Cover early versus terminal failure observation where needed, and retain cancellation/turn isolation checks. Show a failing regression control; run every changed test directly from the package root, the focused ACP suites as applicable, and `npm run check` including its test-policy step. Report exact outcomes.
4. Add `packages/coding-agent/.changes/papi-39-acp-prompt-failures.md`. Update only the ACP transport sentence in `docs/upstream-feature-inventory.md` with validated evidence, coordinating any actual same-hunk overlap. Cross-reference TASK-1 (now PAPI-1) for the mixed upstream repair; do not edit that task or create a duplicate. Do not claim adjacent ACP parity or authorize merge, release, activation, restart, or cleanup.

5. Owner-accepted revision: classify Bedrock proxy ECONNRESET and ETIMEDOUT from provider diagnostics after the HTTP status guard, retaining conservative text fallback. Report valid-session pre-turn stop, pause-release and pending reconciliation faults as non-retryable harness errors without allocating a turn or changing cancellation behavior.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
PAPI-1 (formerly TASK-1) tracks the related repair; this slice changes only the ACP prompt error boundary. Offline regression control: with existing session retry disabled in the faux harness to model an exhausted failure, all five PAPI-39 wire assertions fail on the baseline because structured classification fields are absent.

Offline ACP SDK round trips establish -32603/Internal error and unchanged details. Model reset and timeout use model_transport with network/timeout and retryable=true; an HTTP timeout response and a reset-looking harness snapshot fault are non-retryable. Retry-disabled faux fixtures model exhausted failures and leave the sentinel response unconsumed. Terminal-only failure and existing cancellation and prior-turn isolation passed. From packages/coding-agent: `npx tsx ../../node_modules/vitest/dist/cli.js --run test/suite/acp-features.test.ts test/suite/acp-mode.test.ts test/acp-events.test.ts test/acp-mcp.test.ts` (73 passed); PAPI-39 filtered shuffle runs with seeds 39 and 390 (5 passed each). Root `npm run check` passed including test-policy.

Revision from 45ed05901529709b8466a6bcb6d3faa84c0051a7: the offline PAPI-39 baseline filter gave 4 failed, 7 passed, 30 skipped. Both socket-code cases returned model/unknown and both pre-turn stop and pause-release cases returned unstructured details. The HTTP 408 with ETIMEDOUT and ambiguous TimeoutError controls remained non-retryable. With the revision, the four focused ACP suites passed (79 tests) and the PAPI-39 filtered shuffle runs passed with seeds 391 and 392 (11 passed each). Root npm run check passed including test-policy; git diff --check passed. Pending reconciliation uses the specific lifecycle awaited by the follow-up; separate wire controls cover failed stop and pause-release rejection, not pending reconciliation. No live provider calls.

Accepted integration finding: published main 7589a5d4a02e1ca84c6763b530d95cb6b62ad5c7 inherits PAPI-71 (d09aa737b and c97dd4a38). An ordinary three-way preview against PAPI-39 candidate 98e1dbbcedf20fda6a6355777f357ec407fdc33f conflicts in acp-mode.ts final-assistant observation and settlement/response handling. Integrate that exact target only into the existing PAPI-39 Episode branch. Preserve PAPI-71 max_tokens and committed-cancellation/next-command behavior alongside PAPI-39 structured failure fields, original details and no ACP retry. Revalidate both over the offline ACP boundary with negative controls, focused suites, shuffle seeds and repository checks; obtain independent review of the new exact commit. No main merge or release authorized.

Integration validation: resolved ACP final-assistant/settlement conflict while merging exact published main 7589a5d4a02e1ca84c6763b530d95cb6b62ad5c7 into the existing Episode from 98e1dbbcedf20fda6a6355777f357ec407fdc33f. Both early and settled observations use the same assistant result for stop reason and structured errors. Offline negative control omitted provider diagnostics at both classification sites and cleared the pre-settlement stop reason: 4 expected failures, 10 passed (proxy reset, proxy timeout, HTTP timeout guard, and committed cancellation incorrectly returning end_turn instead of max_tokens). Restored resolution: 82 tests passed in acp-features, acp-mode, acp-events and acp-mcp via package-local Vitest. PAPI-39|PAPI-71 filter passed 14 each with shuffle seeds 3971 and 7139. npm run check and git diff --cached --check against the integration target passed. No live provider calls or standalone pending-reconciliation wire control.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Combined ACP candidate for independent review: PAPI-39 structured model and pre-turn harness errors preserve original details and do not trigger ACP retry; PAPI-71 retains max_tokens, committed-cancellation semantics and following command behavior. Integration only on isolated Episode branch. No main merge or release.
<!-- SECTION:FINAL_SUMMARY:END -->
