---
id: PAPI-317
title: Prevent duplicate transcript rows after compaction refresh
status: Done
assignee: []
created_date: '2026-12-10T04:21:00Z'
updated_date: '2026-12-10T06:38:00Z'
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
    PAPI-178 manual-compaction-ui/evidence.json SHA-256
    e602ba10c0c804aa2334b84ef0af1dd9286d869ce425b54b83b7657c0061e56a
documentation:
  - docs/product-contract.md
type: bug
ordinal: 317000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
PAPI-178 showed one durable queued prompt appearing twice in the interactive transcript after manual compaction: the refreshed context included it and the buffered message event added it again. Correct the shared UI rebuild boundary without dropping unseen rows or collapsing distinct prompts with identical text. This is a display defect, not duplicate persistence or provider dispatch. The timing fixture exercises the in-process components; it does not establish daemon transport behavior or natural late capture by the stock in-process adapter.

Preserve existing session state, public Pi extension APIs, Python callers, and selected provider/account and authentication. No automatic fallback, compatibility break, or new state framework. Validate offline with synthetic sessions and faux provider responses.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 After real manual compaction, a queued prompt appears once whether the rebuilt context includes it or its buffered event supplies it. Test both orders and confirm one durable row and one provider dispatch.
- [x] #2 Two distinct rows with identical text remain visible in order. Existing rename and refinement outcome rows preserve their identity and order; metadata-only rename does not add another visible row.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Add a deterministic regression in `packages/coding-agent/test/interactive-mode-status.test.ts` using PAPI-178’s retained fixture as a starting point. Drive real manual compaction and the actual interactive event queue with an offline faux provider. Gate context capture before and after the queued prompt becomes durable, not merely before and after the promise resolves. After replay settles, assert one visible queued row, one durable queued entry, and one provider dispatch for that prompt in both cases. Keep distinct same-text entries in order (including equal timestamps where practical), preserve the order of a visible rename and a refinement outcome, and assert that metadata-only `session_info` adds no transcript row. Label a seeded outcome as such. The archived late-capture failure is component evidence, not proof of natural in-process late capture, daemon transport, automatic compaction, or terminal paint.

2. Reconcile only duplicate row insertion at the successful `compaction_end` rebuild and the queued `message_start` append in `InteractiveMode`. Match against rows actually rendered after transcript ordering and the tail limit, in the current session generation; an unseen or uncorrelated event must still render. Skip only the already-rendered row insertion, not run state, loaders, refinement settlement, or other event handling. Leave cancellation, refresh failure, reload, replacement/resync, streaming, persistence, and provider dispatch on their existing paths. Do not use text, timestamps, or list position as identity. Reuse the same in-memory user message when the in-process adapter preserves it, or an existing row identity or demonstrably matching snapshot/event boundary. `SessionManager` assigns the durable entry ID at append; normal user payloads do not carry it, and reconstructed custom messages need not share object identity. Do not assume a durable ID is visible at `message_start` or require one on legacy messages.

3. Check the daemon’s fresh cached context and `get_session_context` response against live event delivery. Serialization breaks object identity; the existing reconnect cursor is not by itself a receipt for which rows the context rendered. Prefer an existing exact boundary if it can be proven on both sides. If neither existing identity nor ordering can establish overlap, isolate the smallest missing correlation at the connection boundary before choosing a transport change; do not start with a new protocol or framework. If a wire addition proves necessary, follow negotiated optional metadata, schema/maps, and mixed-version test rules; without correlation, keep rendering rather than dropping possible new rows. Validate any changed daemon seam with a focused offline adapter test. No saved-session migration, public-API change, provider/account/authentication changes, or fork repair.

4. Once implementation is authorized, prove the late-case test fails without the production fix, then run the modified focused suites directly, with multiple shuffle seeds for ordering coverage, plus project test policy and `npm run check` in the authorized checkout. Add the coding-agent changelog fragment and record evidence against the two existing criteria, distinguishing actual adapter coverage from fixture-only timing.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Step 3 resolution — ordinary user rows only. In-process: use the same user-message object when the refresh and `message_start` preserve it. Daemon: opt into the existing `get_session_context` RPC with `includeUserRowStartCursors?: true` only for compaction refresh and only when server capability `session_context_user_row_start_cursors` is advertised. Add optional response data `userRowStartCursors?: Array<{ index: number; cursor: DaemonEventCursor }>` alongside `context`; `index` refers only to that response’s `context.messages`. `[]` means the projection was correlated but no rows matched; absence means no correlation available. Use a private weak association at worker event stamping between the ordinary user-message object and its actual scoped `message_start` cursor; create the sparse response association synchronously with context capture. Preserve the actual cursor through supervisor relay and daemon adapter live/deferred event delivery. No cursor synthesized from transport watermarks. Supervisor must strip the opt-in for an incapable selected/recovered serving worker after routing, independent of supervisor hello. Update `DAEMON_SCHEMA_REVISION` against then-current integration main, `DAEMON_MESSAGE_FIELD_COMPATIBILITY`, the `get_session_context` field compatibility resolver, and affected command/outbound maps and coverage; baseline is schema 44/protocol 7 at 47eb52aa, not a reservation for the next revision. This is a capability-gated optional feature, not a protocol-major break or startup requirement. No event wire shape, attach/chunked snapshot, public Pi/Python API, durable transcript format, or provider/auth change.

For resuming the compaction render, attach the association to its decoded row before ordering/limiting. Record a match only for an ordinary user row successfully displayed after ordering and tail limiting in this rebuild and session generation. Consume a positive match only at user insertion, not at other `message_start` handling. Clear matches on replacement, resync or superseding rebuild. If an otherwise usable cache has no annotation and the peer advertises support, make at most one existing context RPC for enrichment. If optional enrichment fails, keep the usable cached context without suppression. Do not retry for absent/empty correlation, change startup, match text/time/position across captures, or suppress an unmatched, stale or legacy event. Legacy peers may retain duplication rather than lose input.

Use the retained manual-compaction early/late fixture and focused offline cases through actual worker stamp/projection, supervisor gate/relay, and adapter decode/live/deferred delivery, not fabricated UI matcher keys. Capture between start and durable append must render the buffered row; capture after append must render it once. Preserve same-text distinct rows, rename/refinement order and no row for metadata-only rename; assert one durable row and one dispatch for the queued prompt. Cover tail-excluded, unbound and stale-generation cases, correlated empty cache, optional enrichment failure with usable cache, new client/old daemon, old client/new daemon, and capable supervisor/incapable serving worker. No new PTY, automatic compaction, live-provider or broad transport-certification program.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Fixed duplicate queued user rows after manual compaction refresh. The UI now skips only an insertion whose row was already displayed; unmatched rows and distinct same-text prompts remain visible. The offline manual-compaction fixture verified both capture orders, one durable queued row and one provider dispatch, preserved rename/refinement order, and no additional metadata-only rename row. Daemon coverage verified exact row/event correlation, live and deferred delivery, legacy direct routing, and usable-cache fallback; it was not an end-to-end daemon compaction or terminal-paint test. Merged to main at 976fe8c569a001ad87d6d524364a3345471fc927. Four changed suites passed 371 tests on v2; the final test-only revision passed all 127 adapter tests, both focused shuffle runs, and the full repository check, with production bytes unchanged.

Main CI 48486000947 failed; all six surfaced test failure locations matched the already-failing parent CI 48400198733. This task closeout does not claim globally green CI or release qualification.
<!-- SECTION:FINAL_SUMMARY:END -->
