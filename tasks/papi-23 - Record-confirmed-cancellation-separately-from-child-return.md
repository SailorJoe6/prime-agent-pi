---
id: PAPI-23
title: Record confirmed cancellation separately from child return
status: In Progress
assignee: []
created_date: '2026-11-22T22:18:00Z'
updated_date: '2026-12-07T00:26:00Z'
labels: []
milestone: m-2
dependencies: []
references:
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/71beca9478f552dc6fc898bba9685f9ce00515cf
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/6cd28f90e2391441850485c94b3ff099f579ef7a/packages/coding-agent/src/core/semantic-edges.ts
documentation:
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/dfba53a40c277c8341930024b014ffbdaf7e1e68/docs/upstream-feature-inventory.md#python-shell-and-durable-session-control
type: feature
ordinal: 23000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
v0.10.2 records a cancellation edge (71beca9478f5), supervisor + parent semantic ledger. Restart/update alone is not cancellation. Not TASK-2 orphan settlement. Keep old return readers and records usable. Preserve existing Python callers, session IDs and legacy records; negotiate optional daemon features.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Confirmed cancel/delete-live/parent-kill records one request-anchored parent→child cancelled edge with correct cause, no clean return.
- [ ] #2 Refused abort leaves child live/retryable with no cancel edge.
- [ ] #3 Natural completion records normal return only.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Trace the existing explicit cancel, live-child deletion and parent termination paths through `agent-session.ts` and the daemon. Identify where each confirms cancellation versus where it merely requests an abort or performs cleanup. Use the existing durable session identities and the request associated with the child, not the parent’s latest unrelated request; preserve current cancellation, deletion and Python caller behavior.
2. At the confirmed cancellation boundary (not merely an accepted delete or a truthy subtree result), record one request-anchored parent-to-child cancellation edge with the actual cause in the parent semantic ledger. Coordinate supervisor and parent paths so they do not double-record or record a clean return for the same canceled run. Leave refused aborts live and retryable without a cancellation edge; leave natural return on the existing return path. Do not infer cancellation from restart, update, or orphan settlement.
3. Keep legacy ledger records and return readers usable without migration. Prefer leaving the daemon wire unchanged; if optional wire metadata is needed, negotiate it under the repository compatibility rules and verify fallback. Preserve public extensibility, Orca, Prime Claw and Python integration contracts.
4. In existing offline daemon/session and semantic-ledger suites, drive confirmed cancel, delete-live and parent termination through their real supported entry points and inspect the persisted parent ledger: one edge per affected child, correct IDs/request/cause, no clean return. Exercise a refused abort that remains retryable and natural completion with only the existing return edge. Verify legacy read/return behavior and that restart/update alone do not record cancellation. Use deterministic completion signals and prove tests fail with the behavior removed. Run changed suites directly, focused ordering cases with multiple shuffle seeds, `npm run check` and `npm run check:test-policy`. Add a short reader-facing record description and changelog fragment if applicable; record exact results and limits on this ticket.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Slice 1: add durable child_cancelled records and wire the in-process AgentSession explicit-cancel/live-delete boundary. Use the child-associated parent request and durable child session ID; retain parent_delete/user_cancel reason values, replay deduplication and legacy return folding. Supervisor/daemon cancellation confirmation, parent-kill coverage and full acceptance remain follow-up, not claimed complete. Upstream reference inspected locally with git show 71beca9478f552dc6fc898bba9685f9ce00515cf. No daemon wire change is planned for this slice.

Slice 1 refinement: inspection showed run.abort discards the asynchronous child.abort promise; a synchronous callback return is not confirmation. Narrowed implementation to explicit deletion of live in-process children after runtime cleanup fulfills. Removing finished children emits no cancel event. Cancel/refused-abort recovery, parent-kill and supervisor paths remain unfinished; no acceptance criterion is marked complete. Added durable replay/dedup/unknown-reason tests and deletion tests using explicit start/cleanup/settlement signals, without new delays/polling. Initial focused test invocation could not start because this isolated worktree had no node_modules; installing the locked native dependency environment with npm ci before validation. Catalog snapshots generated successfully via npm run catalog:assets (1369 models, 69 services); generated files remain ignored.
<!-- SECTION:NOTES:END -->
