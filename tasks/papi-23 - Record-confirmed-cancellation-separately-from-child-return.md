---
id: PAPI-23
title: Record confirmed cancellation separately from child return
status: In Progress
assignee: []
created_date: '2026-11-22T22:18:00Z'
updated_date: '2026-12-07T02:00:00Z'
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
  - docs/child-cancellation-ledger.md
modified_files:
  - packages/coding-agent/src/core/agent-session.ts
  - packages/coding-agent/src/core/semantic-edges.ts
  - packages/coding-agent/test/agent-session-semantic-edges.test.ts
  - packages/coding-agent/test/semantic-edges.test.ts
  - docs/child-cancellation-ledger.md
  - packages/coding-agent/.changes/papi-23-child-cancellation-ledger.md
  - packages/coding-agent/src/modes/daemon/daemon-mode.ts
  - packages/coding-agent/test/daemon-mode.test.ts
  - packages/coding-agent/test/agent-session-recursion.test.ts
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

Slice 1 checkpoint (not full-task completion): local code commit 756d00ab8ea24619c48783501f27667dd3560dfa. Implemented child_cancelled records with durable parent/child IDs, original child-associated parent request, reason parent_delete, replay deduplication, unknown reason retention and cancelled-return suppression. Live in-process deletion records only after runtime cleanup fulfills; finished-child deletion records no cancellation. Serving-model adapters now preserve semantic unwrapping, fixing inherited child/side-question provenance without changing request-body fingerprint order. Docs: docs/child-cancellation-ledger.md. No daemon wire or Python API change.

Validation from packages/coding-agent: npx tsx ../../node_modules/vitest/dist/cli.js --run test/semantic-edges.test.ts test/agent-session-semantic-edges.test.ts passed 75/75; repeated with --sequence.shuffle --sequence.seed=23 and --sequence.shuffle --sequence.seed=71, each 75/75. Temporarily disabling the production cancellation append made the two new recorder tests and live-deletion test fail (3 expected failures); restored source before final passing runs. Initial full suite exposed side-question/child provenance failures; both pass after preserving outer-wrapper unwrapping. npm run check passed, including check:test-policy, types, installer, 31 push-guard cases and browser-smoke; pre-commit reran it successfully. npm ci completed with existing audit findings (30 vulnerabilities) and install-script warnings; no dependency changes or audit-fix run. Exact logs: /var/folders/4_/twy0wz3s1mq650wnqzn1b8rr0000gq/T/papi-23-validation-8brr9epv.

Publication limit: git push -u origin JLanders/prime-agent-papi-23-episode-bbaf561c returned exit 1, remote rejected (failed). Subsequent exact git ls-remote returned no branch. Code commit 756d00ab8ea24619c48783501f27667dd3560dfa remains UNPUBLISHED in the clean Episode worktree; no retry or merge performed. Owning Conversation informed and retains code-push disposition. This task evidence update is separate, within the specific coordinator-granted window based on 45cc1e2ecc6b7a071409d3f257344559bf697fe6.

Remaining: explicit cancel confirmation/refused-abort live-retryable behavior, parent-kill/supervisor paths, and their focused offline tests. Full upstream cancellation parity is not claimed. All acceptance criteria and status remain unchanged. No new slice, lifecycle mutation, main merge, runtime activation or resource cleanup.

Slice 2 checkpoint: local-only code 625610174b0a2488a0a746cf071eb5a373daff24, descended from local-only 756d00ab8ea24619c48783501f27667dd3560dfa. Explicit in-process cancelRlmChildRun now retains the child's asynchronous abort confirmation. Its boolean remains admission, not completion: provisional cancelled status is shown immediately, but publication rejection, quiescence abandonment and user_cancel ledger append wait for fulfillment. Rejected abort restores prior live status/error without a cancellation or return claim, and the child remains retryable. Repeated pending cancellation does not suppress terminal delivery or prematurely settle the run. Completion/error paths join pending confirmation before choosing a return outcome. A later parent abort/update or explicit deletion supersedes pending explicit cancellation; refusal does not resurrect that newer cancellation, and generic restart/update do not acquire a user_cancel claim. Existing successful live-delete cleanup owns parent_delete when deletion overlaps pending explicit cancellation. No daemon wire, public boolean signature, Python API or runtime activation changed.

Persisted-parent-ledger regressions cover the actual child.abort path; refusal followed by retry and confirmed cancellation with original spawn-associated parent request despite a newer unrelated turn; repeated cancel at pending refusal/confirmation; no early claim or duplicate claim; no clean return after cancellation; natural completion and normal return/terminal delivery after refusal; parent-abort/update supersession with no spurious ledger event. Existing recursion descendant cancellation test now awaits its explicit deep-abort signal rather than requiring descendants to cancel before asynchronous confirmation. Slice paths: packages/coding-agent/src/core/agent-session.ts, test/agent-session-semantic-edges.test.ts, test/agent-session-recursion.test.ts (test paths relative to packages/coding-agent), docs/child-cancellation-ledger.md and coding-agent changelog fragment.

Final native validation from packages/coding-agent: npx tsx ../../node_modules/vitest/dist/cli.js --run test/agent-session-semantic-edges.test.ts test/semantic-edges.test.ts test/agent-session-recursion.test.ts passed 179/179. Same three files with --sequence.shuffle --sequence.seed=23 and --sequence.shuffle --sequence.seed=71 each passed 179/179. npm run check passed, including mandatory check:test-policy, types, installer, 31 push-guard cases and browser smoke; code commit pre-commit repeated all checks successfully. Disabling only the new explicit-cancel append caused the real-child-abort regression to fail on missing durable child_cancelled; restored production source before final passing runs. Initial run failed the prior synchronous descendant assertion; replaced it with a concrete abort signal. Another run timed out because the new stream fixture also hung on the parent's cancellation notice containing the child name; narrowed the hang to the actual child task, without changing timeouts. Diagnostic process stopped after confirming that cause. No retry-to-green wrapper or live provider calls. Logs: /var/folders/4_/twy0wz3s1mq650wnqzn1b8rr0000gq/T/papi-23-validation-8brr9epv/explicit-*.log.

Publication remains limited: 625610174b0a2488a0a746cf071eb5a373daff24 is UNPUBLISHED and the Episode code worktree is clean. The earlier code push rejection remains unresolved by the owner; no code push was retried. This notes-only update uses the specifically granted short PAPI-23 task window based on 35a8f5b973a884fe1f42e05aa2fab77ca02e075e. Task status and all acceptance criteria remain unchanged.

Remaining, not claimed complete: parent-kill and supervisor ledger wiring, descendant cancellation cause coverage, and explicit cancellation admitted before a child runtime exists. Investigation found daemon abort replies after requestAbort admission, cancel_rlm_child boolean also covers terminal-notice suppression, and killed parent close cascades children before parent disposal; use successful child-close confirmation and captured direct-parent/child spawn attribution for a later bounded kill slice, not generic dispose/restart/update or a truthy receipt. Full task/upstream parity remains unfinished. No merge, lifecycle status, ownership, finalization or resource cleanup performed.

Slice 3 local checkpoint (partial task, not full upstream parity): 91515e02e6e67919cc008494be30b68bab00be0f, descended from local-only 625610174b0a2488a0a746cf071eb5a373daff24. Successful worker-local daemon parent-kill close now writes close:killed cancellation records through each exact direct parent's existing live recorder, using the durable child session ID and original spawn-associated parent request. Before teardown releases a live child, prepareRlmChildClose matches its exact direct run ID and AgentSession object, marks it cancelled and suppresses return/terminal publication without invoking abort or writing an event. Fresh killed closure first completes scheduled-job persistence, then reserves the resident descendant tree synchronously before cascade. The actual child close supplies confirmation, not reservation admission, subtree truthiness, supervisor forwarding or process exit. Failed child close discards its receipt, including weaker shutdown cascades that preserve the existing swallowed-error behavior. If kill joins a weaker in-flight root close, successful reason upgrade confirms only surviving successful descendant receipts. Completed/error/settled children are not newly reserved. No daemon wire, existing public signature, Python API, session identity or live runtime changed.

Persisted-ledger regressions in existing daemon-mode.test.ts use real daemon/AgentSession children and the offline faux provider. The child commits a tool turn then blocks a later request on its abort signal; a newer parent turn proves the cancellation still anchors to the original spawn request. Seven cases cover supported handleCommand kill, child disposal failure, real internal update and shutdown workflows, natural completion followed by kill (normal return only), supported kill joining a gated shutdown, and joined shutdown with child disposal failure. Successful kill cases require exactly one close:killed record and no child_returned; failed-close and non-killed controls require no cancellation. The update/shutdown controls call the real internal closeSession workflow, not full restart/shutdown transport. No forced-stop confirmation is claimed.

Final source validation from packages/coding-agent, with inherited harness variables removed via env -u RLM_SESSION_DIR -u RLM_MAX_DEPTH -u RLM_GLOBAL_HARNESS_STATE_DIR -u RLM_HARNESS_STATE_DIR -u RLM_DEPTH: npx tsx ../../node_modules/vitest/dist/cli.js --run test/daemon-mode.test.ts passed 114/114; the same file with --sequence.shuffle --sequence.seed=23 and --sequence.shuffle --sequence.seed=71 each passed 114/114. Semantic/recursion command with the same env prefix and test/semantic-edges.test.ts test/agent-session-semantic-edges.test.ts test/agent-session-recursion.test.ts passed 179/179. Final npm run check and code commit pre-commit both passed policy/types/installer/31 push-guard cases/browser smoke. Root reviewed actual diff, final outputs and tested source hashes. Three separate temporary mutations failed the relevant persisted-ledger regression as required: omit daemon append (missing cancellation), omit joined descendant confirmation (missing joined cancellation), omit failed-close receipt discard (false cancellation on joined child failure). All production behavior restored before final 114-test runs and check; no skips/retries/live provider calls added.

Failure accounting is retained, not treated as clean runs: early fixture attempts timed out or lacked the child's committed request because child extension loading reset the faux API registry; fixture now preserves its registered stream and uses a deterministic checkpoint tool. A pre-final full run had two existing depth/family failures from inherited RLM_DEPTH=1; native runs now remove only the listed harness variables. Two control failures collected after disposal cleared child lookup; tests now capture the actual collection promise while live and await that same lifecycle promise. A pre-final 112-test seed23 and 113-test normal pass belong to earlier candidates, not final-source counts. All logs, exact commands, source hashes and run summaries: /var/folders/4_/twy0wz3s1mq650wnqzn1b8rr0000gq/T/papi-23-validation-8brr9epv/parent-kill-validation.json; final logs parent-kill-final114-full.log, parent-kill-final114-seed23.log, parent-kill-final114-seed71.log, parent-kill-semantic-recursion.log and parent-kill-final114-check.log in the same directory. Code commit hook output also passed without changing tested bytes.

Publication and remaining limits: 91515e02e6e67919cc008494be30b68bab00be0f is LOCAL/UNPUBLISHED in the clean Episode worktree. No code push retry, runtime activation, merge, status/AC, ownership, finalization or resource cleanup performed. This task-only notes/modified-files update uses the coordinator/owner-granted window based on 912c3d066dabebddee08d40e6de6c589ba47147c. Graceful worker-local close is implemented/tested; supervisor forwarding uses that existing route, but no supervisor subprocess/forced-stop parity is proven. Explicit-cancel descendant causes and cancellation admitted before a child runtime exists remain unfinished. A failed descendant close produces no confirmation; no new rollback/retry subsystem is claimed. Full task completion is not claimed; status remains In Progress and all acceptance criteria remain unchecked.
<!-- SECTION:NOTES:END -->
