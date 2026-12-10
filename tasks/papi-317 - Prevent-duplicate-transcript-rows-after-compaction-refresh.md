---
id: PAPI-317
title: Prevent duplicate transcript rows after compaction refresh
status: In Planning
assignee: []
created_date: '2026-12-10T04:21:00Z'
updated_date: '2026-12-10T04:32:00Z'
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
- [ ] #1 After real manual compaction, a queued prompt appears once whether the rebuilt context includes it or its buffered event supplies it. Test both orders and confirm one durable row and one provider dispatch.
- [ ] #2 Two distinct rows with identical text remain visible in order. Existing rename and refinement outcome rows preserve their identity and order; metadata-only rename does not add another visible row.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Add a deterministic regression in `packages/coding-agent/test/interactive-mode-status.test.ts` using PAPI-178’s retained fixture as a starting point. Drive real manual compaction and the actual interactive event queue with an offline faux provider. Gate context capture before and after the queued prompt becomes durable, not merely before and after the promise resolves. After replay settles, assert one visible queued row, one durable queued entry, and one provider dispatch for that prompt in both cases. Keep distinct same-text entries in order (including equal timestamps where practical), preserve the order of a visible rename and a refinement outcome, and assert that metadata-only `session_info` adds no transcript row. Label a seeded outcome as such. The archived late-capture failure is component evidence, not proof of natural in-process late capture, daemon transport, automatic compaction, or terminal paint.

2. Reconcile only duplicate row insertion at the successful `compaction_end` rebuild and the queued `message_start` append in `InteractiveMode`. Match against rows actually rendered after transcript ordering and the tail limit, in the current session generation; an unseen or uncorrelated event must still render. Skip only the already-rendered row insertion, not run state, loaders, refinement settlement, or other event handling. Leave cancellation, refresh failure, reload, replacement/resync, streaming, persistence, and provider dispatch on their existing paths. Do not use text, timestamps, or list position as identity. Reuse the same in-memory user message when the in-process adapter preserves it, or an existing row identity or demonstrably matching snapshot/event boundary. `SessionManager` assigns the durable entry ID at append; normal user payloads do not carry it, and reconstructed custom messages need not share object identity. Do not assume a durable ID is visible at `message_start` or require one on legacy messages.

3. Check the daemon’s fresh cached context and `get_session_context` response against live event delivery. Serialization breaks object identity; the existing reconnect cursor is not by itself a receipt for which rows the context rendered. Prefer an existing exact boundary if it can be proven on both sides. If neither existing identity nor ordering can establish overlap, isolate the smallest missing correlation at the connection boundary before choosing a transport change; do not start with a new protocol or framework. If a wire addition proves necessary, follow negotiated optional metadata, schema/maps, and mixed-version test rules; without correlation, keep rendering rather than dropping possible new rows. Validate any changed daemon seam with a focused offline adapter test. No saved-session migration, public-API change, provider/account/authentication changes, or fork repair.

4. Once implementation is authorized, prove the late-case test fails without the production fix, then run the modified focused suites directly, with multiple shuffle seeds for ordering coverage, plus project test policy and `npm run check` in the authorized checkout. Add the coding-agent changelog fragment and record evidence against the two existing criteria, distinguishing actual adapter coverage from fixture-only timing.
<!-- SECTION:PLAN:END -->
