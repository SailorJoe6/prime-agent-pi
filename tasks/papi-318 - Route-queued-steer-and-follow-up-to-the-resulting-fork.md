---
id: PAPI-318
title: Route queued steer and follow-up to the resulting fork
status: In Planning
assignee: []
created_date: '2026-12-10T04:22:00Z'
updated_date: '2026-12-10T04:44:00Z'
labels: []
milestone: m-2
dependencies: []
references:
  - >-
    .backlog/tasks/papi-178 -
    Verify-compaction-row-identity-and-queued-branch-routing.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/7e3117ba85718ff618d104dd828f92cfa6d20640
  - >-
    PAPI-178 fork-before-hook/evidence.json SHA-256
    b22dc74d00026e647ff9fe77f34e88b937b87a6067cfdf589f1e8fab1f23d4fe
documentation:
  - docs/product-contract.md
type: bug
ordinal: 318000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
PAPI-178 showed direct runtime fork writing steer and follow-up to the source during the deferred before-fork hook. After hook release, requests used source-only context before replacement bound; the selected fork never received the prompts. Hold arrivals across the actual fork boundary and route them according to the resulting session. The tested boundary is direct runtime; existing daemon and extension callers delegate in source, not proven by a transport test. Navigation behavior is not repair scope.

Preserve existing session state, public Pi extension APIs, Python callers, and selected provider/account and authentication. No automatic fallback, compatibility break, or new state framework. Validate offline with synthetic sessions and faux provider responses.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 For steer and follow-up admitted during a deferred fork, neither prompt is dispatched nor appended to the source while the fork is unresolved. After successful replacement, each reaches the selected destination once, with the intended ancestry and no source-only context or source append. Cover the before-fork hook and relevant replacement handoff.
- [ ] #2 If fork is cancelled or fails, accepted work stays with the still-valid session or existing recovery path, without silent loss, double delivery or writes to an unbound destination. Preserve normal caller binding and existing cancellation/error reporting.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Add deterministic coverage in `packages/coding-agent/test/suite/agent-session-runtime.test.ts` around the actual `AgentSessionRuntime.fork` and normal steer/follow-up admission, using the suite harness, deferred signals, synthetic sessions and a faux provider. Start with a real `session_before_fork` handler and a persisted source with a selected lineage and a source-only tail, as in PAPI-178. Add arrivals during the replacement build/rebind, including after the replacement object exists but before it is ready. Assert acceptance where appropriate, no provider dispatch or source append for those actions while unresolved, then one destination request and one durable destination row per action, with the intended parents and no source-only context. Run a sensitivity check without the production change. Cover the shared boundary across the persisted and in-memory paths; keep `navigateTree` as a regression neighbor, not a fix target.

2. Establish a fork-scoped hold synchronously before `emitBeforeFork`. Anchor it in the runtime, where it can span both `AgentSession` instances. Reuse the existing queued-work pause, action admission and commit-fence semantics where applicable; the pause alone neither survives disposal nor intercepts later arrivals. Keep the hold across target selection, lease acquisition, shutdown/disposal, build, apply and rebind/listeners, not just the hook or the `_session` assignment. Coordinate the drain with the existing `withSession` callback so its binding/result and ability to submit work do not change or deadlock; a callback error must not replay an already committed handoff. Preserve accepted action IDs, payloads, delivery mode, ordering, and existing coalescing/cancellation semantics. Transfer ownership once and admit to the bound destination through the normal scheduler. Do not re-submit text, copy the entire source queue, replay in-flight work or let new arrivals bypass the hold during transfer. Leave unrelated work and callers on their existing paths.

3. Handle failure according to the actual binding boundary. A hook veto or validation/lease failure before invalidation can release held work to the same still-valid source and preserve the original cancel result/error. Once source invalidation or disposal has begun, do not guess source validity from its pointer or lease. Before teardown can clear the actions, retain the accepted but undispatched fork actions under one owner. Reuse the existing action recovery/restore representation as needed; its snapshot is a copy, not a transfer, and the daemon recovery journal records operation state, not queued payloads. Keep uncommitted actions recoverable under their exact binding until an existing recovery path establishes a valid session; do not drain to an unbound replacement, replay an already transferred action, or automatically switch sessions. The in-memory path mutates its manager before teardown, so release to source only if its original lineage is still intact. Cover a veto, an error with a viable source, and a late build/rebind error through the existing recovery seam, asserting original result/error, retained accepted work, no silent loss or duplicate delivery, and no writes to an unbound destination.

4. Preserve the ordinary in-process, daemon and extension delegation and binding, public Pi/Python interfaces and provider/account/auth behavior. No new wire contract, state framework or fallback. The retained PAPI-178 run establishes the before-hook source-context defect only, not replacement-phase or transport behavior. After implementation authorization, run the affected runtime and queue suites directly, repeat focused ordering cases with multiple shuffle seeds, run `npm run check:test-policy` and `npm run check`, and add a coding-agent changelog fragment. Record results against the two existing criteria without claiming daemon transport coverage from direct runtime tests.
<!-- SECTION:PLAN:END -->
