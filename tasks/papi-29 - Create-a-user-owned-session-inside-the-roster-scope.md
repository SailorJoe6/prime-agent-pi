---
id: PAPI-29
title: Create a user-owned session inside the roster scope
status: Ready for Merge
assignee: []
created_date: '2026-11-22T22:18:00Z'
updated_date: '2026-12-04T06:57:00Z'
labels: []
milestone: m-0
dependencies: []
references:
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/2231687fcdaf2b53b3e932d92192c5696397a1d8
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/6cd28f90e2391441850485c94b3ff099f579ef7a/packages/coding-agent/src/modes/agents-view/agents-view-mode.ts
documentation:
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/dfba53a40c277c8341930024b014ffbdaf7e1e68/docs/upstream-feature-inventory.md#commands-installation-and-terminal-controls
modified_files:
  - docs/upstream-feature-inventory.md
  - packages/coding-agent/src/core/session-manager.ts
  - packages/coding-agent/test/session-manager/file-operations.test.ts
  - packages/coding-agent/src/modes/agent-connection/types.ts
  - packages/coding-agent/src/modes/daemon/daemon-mode.ts
  - packages/coding-agent/src/modes/daemon/daemon-protocol.ts
  - packages/coding-agent/src/modes/daemon/daemon-session-list.ts
  - packages/coding-agent/src/modes/daemon/daemon-supervisor.ts
  - packages/coding-agent/src/modes/daemon/saved-session-info.ts
  - packages/coding-agent/src/modes/daemon/scoped-session-create.ts
  - packages/coding-agent/test/daemon-mode.test.ts
  - packages/coding-agent/test/daemon-client.test.ts
  - packages/coding-agent/src/modes/agents-view/agents-view-mode.ts
  - packages/coding-agent/src/modes/agents-view/agents-view-state.ts
  - packages/coding-agent/test/agents-view-mode.test.ts
  - packages/coding-agent/test/agents-view-state.test.ts
  - packages/coding-agent/.changes/papi-29-scoped-new.md
  - >-
    packages/coding-agent/test/suite/regressions/4685-daemon-client-modes.test.ts
type: feature
ordinal: 29000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
v0.10.0 scoped new session. Agents view + daemon create. No worker spawn, child ownership, or change to RLM depth policy.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Scoped New in A (different cwd from launch) opens a user session one level below A in A’s cwd.
- [x] #2 Back returns to that row in A.
- [x] #3 Unscoped New remains a root.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Match released v0.10.0 (`763094e1b6a7c17450ee8399b06cda1853847ca5`): see `crates/pa-tui/src/agents_view/data_input.rs` (New), `interactive.rs` (create config), and `interactive/run.rs` (view/chat loop). In Pi, use the roster's resolved scope root A, not its highlighted row or launch config, for the parent identity and A’s cwd. Keep the normal root New path unchanged when unscoped or when there is no saved parent to bind, as in the release.
2. Extend the existing ordinary daemon create path (`agents-view-mode.ts`, `daemon-supervisor.ts`, `daemon-mode.ts`) only as needed to create a fresh, user-owned session one level below A. Keep roster/display lineage separate from worker lifecycle and RLM ownership; do not call spawn, mint worker IDs, change depth policy, or treat it as a fork. Preserve user state and ordinary create/resume behavior. If wire data changes, use the repository’s capability/schema and compatibility test rules; an older daemon must not silently create the wrong session for a supported scope.
3. Reuse the roster’s open/back and selection state so returning from the new chat retains A’s scope and selects the exact created row. Keep existing navigation for other rows and root New.
4. Prove through the roster action and daemon create/readback with offline fixtures: distinct launch and A directories, a fresh user-owned row directly under A (not a spawned child), Back restoring A and the exact created selection, and unscoped New still creating a root. Use existing agents-view and daemon suites, with a failing regression control; run changed tests directly and the required project/test-policy checks. Add a coding-agent changelog fragment and update the scoped New entry in the parity inventory without claiming adjacent features.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
First slice: prove that a fresh saved session can carry a display-only scope parent through session-file write/readback without changing its RLM depth or fork lineage. Existing New sends the launch config unchanged and no parent. Released v0.10.0 selects scope-root file and cwd (or ordinary New if no saved parent). Wire, row placement, and Back remain open until the production create/roster integration is tested.

Storage slice implemented at code commit 54df2d8dc3250492c4e6b7adf65f4547d7a3f9d3: optional rosterParentSession round-trips through fresh JSONL as rosterParentSessionPath; separate from parentSession and RLM depth. Offline fixture uses a parent at RLM depth 2 and confirms a fresh empty transcript at ordinary depth 0 in the scope cwd; ordinary creation writes no roster edge. Regression failed before implementation on missing rosterParentSessionPath; all 50 file-operations tests and npm run check passed. No acceptance criteria checked: wire/create and live/saved roster placement plus exact Back selection still need end-to-end verification. No user-visible change in this slice.

Daemon slice at e44d1174a7cd426d1d23819b5c956e17764da2b5: optional create.rosterParentSession uses the saved scope cwd, creates and persists an empty top-level session, and carries a display-only path in live and saved daemon summaries. No RLM ownership/depth change. Protocol 7 schema 32 gates the optional create field with scoped_session_create. The daemon regression failed on launch cwd and absent roster edge before implementation; the four daemon suites passed 216 tests, focused PAPI-29 rerun passed 4, and npm run check passed. Still open: wire the Agents view resolved scope root into create, place live/saved rows, verify exact Back and root New, and confirm old-client/new-daemon behavior at the wire boundary before merge review. No product criteria checked; not a merge candidate.

Agents view slice at 83e74ec0fdb9ca661452f619091223090d38b5ab: New uses the resolved saved scope root even with a different row highlighted, and omits the scoped field without a saved scope. Live and saved user-owned rows appear directly in that scope, including empty fresh sessions, without counting as workers. The three new scoped regressions failed before the fix; all 168 tests in agents-view-mode, agents-view-state, agents-view-roster and agents-view-empty-sessions passed, as did npm run check and pre-commit. Changelog and parity inventory updated. No criteria checked yet: still need the combined offline New and exact Back selection proof through the normal supervisor path (including unscoped root), plus old-client/new-daemon wire coverage before candidate review.

Production-path Back checkpoint at 3e4d58a89c584dba12009d2185b29ddfd98bba9d: isolated supervisor and ordinary worker, faux offline provider, saved scope A and competing row with a different launch cwd. Drives real Agents view and chat keyboard actions: Ctrl+N opens an empty top-level user session in A; Back+Enter reopens the exact created session; Left out of restored scope reopens A. Verified saved file ID, cwd and display parent; no fork path or RLM child ID. The regression exposed hidden draft rows and a failed immediate reopen during empty detach eviction; scoped drafts now remain visible and are exempt from that immediate eviction. Validation: 222 tests in 4685-daemon-client-modes, agents-view-mode, agents-view-state and daemon-session-list; focused PAPI-29 shuffled with seeds 19 and 41; npm run check and pre-commit passed. Criteria 1 and 2 checked. Unscoped root New through Agents view and old-client/new-daemon wire proof remain, followed by independent same-provider Astra review. Not a merge candidate.

Root New and wire checkpoint at 7903068926e91d5e2cc0083c6f04153d19d2d516 (test-only): in the same production Agents view flow, Ctrl+N at root opens a distinct, empty depth-zero user session in launch cwd, without roster parent, worker ID or fork lineage. Back+Enter opens an existing nonempty row, not the ordinary empty draft. A separate raw Unix socket fixture sends the pre-change protocol-7/schema-31 create envelope without a roster parent to the new capability-advertising supervisor, proving it returns and persists an ordinary root. Prior new-client/old-daemon refusal remains covered. All 397 targeted tests, both focused shuffle seeds (19 and 41), npm run check and pre-commit passed. A deliberate all-drafts-visible negative control timed out at navigation; it was reverted and is not assertion-level evidence. Criterion 3 checked. Independent exact-candidate review pending.

Independent openai-codex/gpt-6.2-astra review of exact published code 7903068926e91d5e2cc0083c6f04153d19d2d516 and task 340c84f3f6bb2ce34a1bf95b488a3b1db57f7670, compared with integration e9ba6877ce1d3724a7b4087e6e5bd12c16a04c0f: AC 1 and 3 supported; AC 2 fails when a search within A matches only existing row B. Ctrl+N creates N correctly, but Back restores the search and filters out N before selection restoration; Enter goes to B. Reviewer reproduced this in the candidate reconcile/filter/row code and identified the supported key path in agents-view-mode.ts (1168–1171, 1542–1562, 2052–2054). Existing full-path regression uses an empty query. Reopened AC 2 and narrowed the summary. Proposed next bounded repair, pending owner disposition: make N visible and selected on return after successful scoped New, without changing ordinary opens or root New; add a red/green production-path Back+Enter regression with the search matching only B, then repeat exact-candidate review. Old-client/new-daemon evidence is a wire fixture, not a historical binary run. No code or lifecycle change for this review record; not ready to merge.

Active-search Back fix at 53fd7149dddbd6f0de3b0a661b73c4100d7c8bba: clear the persisted roster query only after successful Scoped New, before saving the new selection for Back. The offline production-path regression types a query matching only B and verifies the actual reopened durable session ID: before the fix Back+Enter reopened B, after the fix it reopened N. Left out of restored scope opens A. The same test rechecks scoped cwd, display-only parent, fresh transcript, ordinary root New in launch cwd, and empty root draft filtering. The roster unit cases verify query preservation for unscoped New and the no-saved-file fallback. Both mixed-version create cases remain covered; old-client/new-daemon is a schema-31 wire fixture. All 397 targeted tests, both focused shuffle runs (19 and 41), npm run check and pre-commit passed. No daemon wire change in this slice. Independent exact-candidate review pending; no lifecycle promotion.
<!-- SECTION:NOTES:END -->

## Comments

<!-- COMMENTS:BEGIN -->
created: 2026-11-28T19:39:00Z

---

Episode creation blocked: the allocated Orca worktree was prepared and its launch run dispatched, but Prime Agent startup stopped at a daemon-version mismatch prompt warning that takeover would terminate one busy session. Binding timed out; no Episode session or execute admission was verified. The same operation and resources are preserved, with no replay. Unblock by resolving the daemon-version mismatch without interrupting active work, then reconcile the existing launch and initial-assignment evidence before any supported same-operation recovery.

---

created: 2026-12-04T05:53:00Z

---

The daemon mismatch was cleared without replay. Under operator approval, retired only failed allocation 862d122c-4817-4dfc-927f-09cd37f1023b at f02d0183a47b6e76a3cb6debfc03b7459bb7ec06; verified worktree, branch and owner slot removed. Disabled launch automation 4a3b5bf6-1119-4941-8c3a-8c4ee88bee2b and run 2b59ff7b-5a4e-42d8-86ea-0c3c01f259a5 were preserved. The watch timeout does not establish historical assignment delivery or nondelivery. Restoring the reviewed plan for one separately authorized fresh Episode after readiness; no fresh assignment sent by this update.

---
<!-- COMMENTS:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Scoped New creates a fresh user-owned session directly under the saved scope in its directory, without worker ownership, fork lineage, or inherited messages. Back restores the scope and selects the new session before its first message, clearing any prior roster search that could hide it. Unscoped New still creates an ordinary root in the launch directory. Offline Agents view and supervisor tests cover both paths and mixed-version create behavior. Independent review pending.
<!-- SECTION:FINAL_SUMMARY:END -->
