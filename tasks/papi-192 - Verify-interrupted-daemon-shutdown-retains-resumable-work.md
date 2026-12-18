---
id: PAPI-192
title: Verify interrupted daemon shutdown retains resumable work
status: In Progress
assignee: []
created_date: '2026-12-07T17:27:00Z'
updated_date: '2026-12-18T16:00:00Z'
labels: []
milestone: m-3
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.3
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/efb25e2be62507f8a13a157545d031da213abac9/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/d8c60343799d239b14d85afbb4cab6d9b03d5268
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/modes/daemon/worker-recovery-journal.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/modes/daemon/daemon-supervisor.ts
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 192000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable v0.10.3. Outcome: Graceful shutdown interruption, lost shutdown verdict and death mid-stop retain eligible resumable turns, while explicitly cancelled queued input remains parked. Pi analogue at e5c4410a5555fec75e1410d86511af48abe0cbdc: packages/coding-agent/src/modes/daemon/worker-recovery-journal.ts, packages/coding-agent/src/modes/daemon/daemon-supervisor.ts. Evidence limit: Pi has a recovery journal, not the same Rust worker topology. No current crash-boundary trace establishes these named recovery distinctions. Read-only intake; no reproduction/test execution or confirmed Pi defect is claimed. Preserve documented extensibility, Python callers, state, selected provider/account and existing live task ownership.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Graceful shutdown interruption, lost shutdown verdict and death mid-stop retain eligible resumable turns, while explicitly cancelled queued input remains parked.
- [ ] #2 Event-controlled restart fixtures exercise pre/during/post-stop durable checkpoints; only interrupted active work resumes, with no replay of explicit cancellation or duplicate queued delivery.
- [ ] #3 Record exact source/fixture evidence and classify already safe, architecture-specific N/A, or demonstrated defect with finite separately reviewable repair scope; do not implement based on source resemblance alone.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Bind first-stable v0.10.3 #3407 to observable Pi outcomes, not Rust topology. Preserve docs/product-contract.md, existing state/integrations/Python callers, provider/account and live task ownership. Reviewed source main 3a0ff42c61554a3f0e9ea5479bf62924bd36b780/tree fbb26228a7a5d87e7738294a03877a50df860b99. Upstream d8c60343799d239b14d85afbb4cab6d9b03d5268: shutdown_continue.rs blob 7720622eff76b064b6c71a00d7322718d7d2d43c and fragment blob 6e781979fc6a47c050495b33ef5ed2f4178b4a8d. Graceful shutdown automatically continues eligible interrupted work; lost verdict/mid-stop retains resumability rather than archiving; user-parked queue remains visible, idle and undelivered. Those are distinct cases. Current source inspection alone confirms neither safety nor a Pi defect.
2. First bounded fixture: one test-only sibling describe in existing test/daemon-supervisor-process.test.ts, preserving all existing kernel-dependent cases, enclosing bootstrap hook and pinned launch checks. Reuse the same published real CLI/supervisor/workers and existing tools-disabled faux-provider pattern. Factor only minimal private launch/diagnostics lifetime; no production change, mock restart, skip, broad setup bypass, optional runtime flag, borrowed Builder runtime, acquisition or prestart. Bind exact event-driven fixture structure before execution. No verified offline kernel closure or kernel-free boot is claimed. The first admitted native case must establish its normal no-tools startup precondition; a startup/runtime/gate failure is fixture evidence, not a counted product defect, and stops without retry or acquisition.
3. On one real supervisor, hold eligible active synthetic work A. In separate session B, hold its synthetic active turn, publicly admit a unique queued follow-up, require queued:true and get_queue visibility, then issue B-only abort. Observe actual B settlement, idle state and the still-visible parked marker; confirm A remains held. Deleting input or abort_and_clear_queue is not a substitute for parked state. Use existing APIs; no new queue API or forced single-session topology. If these preconditions cannot be established, preserve the outcome and stop.
4. Capture actual durable session/journal/action bytes and markers before and after graceful shutdown. Journal busy/operation rows do not themselves persist queued payloads; identify any genuine persisted queue representation, otherwise leave queue durability unproven. Distinguish shutdown reply from actual owned supervisor/worker exit and writer settlement. Restart the same disposable profile without manual prompt/resume/create to manufacture continuation. Observe one automatic A continuation and durable result, no duplicate dispatch and no B marker delivery at a concrete recovered/end/idle boundary. Inspect an already-available recovered B queue without stimulating work; lost-but-undelivered is not parked. No elapsed-silence assertion or mock state carry.
5. Register framed native supervisor startup-complete stderr, error/exit/close and public progress listeners before launch/traffic. Verify exact private socket/generation with one hello after the native ready witness. No connectEventually, socket polling, sleeps, retry loops, microtask-count readiness or deadline-as-success. Finally release synthetic gates, settle replies, close owned clients/listeners and join owned child/writer completion before exact disposable cleanup; retain evidence on any unresolved ownership or settlement. Never signal foreign/unverified PIDs. Use private short TMP, HOME/XDG/profile/cache, external network denial and owned local IPC. Recheck placement, ownership, source/native refs and capacity before resource action. Proposed same-owner DIRECT placement: papi-192-interrupted-daemon-shutdown; source cap128MiB/private cap2GiB. Frozen offline inputs only: manifest50d2907f475e88e15ed91340a17faf65f93d8d8f19855c4d01076c154a0fb938, 647 rows/1295 files, source210201307B/approved serialization210201741B; no new capture/install input or shared-cache writes. Retain P188 resources.
6. Before a pass claim require actual selected1/pass1/fail0/exit0 plus substantive real restart/durable/public-delivery and parked-state assertions. Preserve first failure, exact commands, complete output, fixture bytes and source hashes. Do not repair production based on resemblance or rerun to green. Once the exact fixture and first result are reviewed, separately scope remaining pre/during/post-stop checkpoints, lost verdict and death mid-stop, keeping all three acceptance criteria open until their evidence is established. Classify already safe, architecture-specific N/A with evidence, or demonstrated defect with a finite separately reviewed repair. No production repair or wider crash matrix is authorized by this first-slice plan.
7. Planning publication is not allocation or execution readiness. Fresh source/native/ownership/input checks and a separate bounded admission are required for the test-only fixture and its first run. Later modified tests require focused direct execution, meaningful production-behavior negative control where applicable, relevant order/shuffle checks, full npm run check output and npm run check:test-policy. No native completion, source publication, CI rerun, release or activation is inferred.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-12-18 Root-selected bounded direct source continuation: one event-controlled offline regression at the real daemon update/session-disposal boundary for the retained missing durable interrupted toolResult. Direct source-owned checkout /Users/jlanders/worktrees/prime-agent/papi-192-update-result-settlement; branch JLanders/papi-192-update-result-settlement; exact base 00494910dc2ca8ab501a14434450f3b6c0c4bd2c. Historical P192 checkout and dirty fixture retained unchanged; no same-task managed Episode conflict in current primary ownership. RED first; only causal settlement/persistence evidence permits the smallest targeted repair, followed by focused validation, normal checks and independent review. No compiled/live lifecycle trial, real provider, merge/release/activation or cleanup. Original three AC remain unchecked/In Progress; lost verdict and death mid-stop are not claimed by this strict-result slice.

2026-12-18 Root accepted bounded OFFLINE d561 source slice only. Immutable reviewed source tuple: commit d561f0405c33e8baffea453e3d8a560e98359004; tree d5a8442b427ecb0823363241ff954164392ac51b; parent 00494910dc2ca8ab501a14434450f3b6c0c4bd2c; branch JLanders/papi-192-update-result-settlement. Operator merge boundary only, not merge permission; never amend/rebase/retag this checkpoint. Narrow change awaits agent-loop and final session-event settlement before update disposal. Existing4257 new regression RED0durable results at before-invalidate on original production; final negative control1RED/14PASS; exact candidate restoration. Final file15/15 and shuffled192/193 each15/15; four selected related casesPASS; full check, standalone test-policy and final normal-hook check939/no fixes PASS. Independent actual openai-codex/gpt-6.1-sol MAX reviewer sub-e394040d found no material/blocking defect read-only; Root independently accepted exact diff/logs/restored hashes. Evidence: session-artifacts/01a20f77-07d4-756a-a66f-a73feeea8125/papi192-source-result-settlement-01/REPORT.md and named logs.
Limits: durable/raw/presented interrupted result, one execution and unchanged B user hold are SOURCE-trial evidence, NOT actual compiled restart/no-replay/B rehydration, lost verdict/death mid-stop, general failing-write guarantees, original3AC completion or release qualification. Historical failed strict oracle remains failed. Status In Progress, all original3AC unchecked; Description/Plan/references unchanged.
Root newly admits ONE next smallest OFFLINE post-manifest-publication lost commit/stop acknowledgement source-fixture phase, same worker/owned checkout/locked environment. Inspect production persistence/commit-stop/supported restore and existing module suites first; avoid redundant coverage. Use disposable paths/event-controlled fake transport, actual saved bytes and production recovery outcomes; preserve full B IDs/payload/policy/hold, A eligibility and no duplicate source delivery. Only useful finite source validation; report intrinsic compiled/live proof need rather than fabricate proof. No fourth compiled/live trial, paid provider, daemon/kernel/active-worker fault, new actor/workspace/task, main merge, activation/release/cleanup, broader framework or unrelated scope. Any new causal nontrivial repair needs scoped facts; any new source/test diff requires its own focused review. This Notes-only writer is serialized after Builder322 actual release and will be released before long tests/review.
<!-- SECTION:NOTES:END -->
