---
id: PAPI-25
title: Reattach opt-in persistent shells after restart
status: Ready for Merge
assignee: []
created_date: '2026-11-22T22:18:00Z'
updated_date: '2026-12-06T00:26:00Z'
labels: []
milestone: m-1
dependencies: []
references:
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/e8dc899692b3187fdeed329e1cc477a43adfeeca
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/6cd28f90e2391441850485c94b3ff099f579ef7a/prime-agent-runtime/src/rlm/bash.py
documentation:
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/dfba53a40c277c8341930024b014ffbdaf7e1e68/docs/upstream-feature-inventory.md#python-shell-and-durable-session-control
  - docs/persistent-shell-worker.md
modified_files:
  - docs/persistent-shell-worker.md
  - packages/coding-agent/src/core/agent-session.ts
  - packages/coding-agent/test/agent-session-recursion.test.ts
  - packages/coding-agent/.changes/papi-25-persistent-shell-recovery.md
  - prime-agent-runtime/src/rlm/__init__.py
  - prime-agent-runtime/src/rlm/_persistent_shell.py
  - prime-agent-runtime/src/rlm/bash.py
  - prime-agent-runtime/src/rlm/persistent_shell.py
  - prime-agent-runtime/test/test_persistent_shell.py
  - prime-agent-runtime/test/test_repl.py
type: feature
ordinal: 25000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
v0.10.1 Persistent shells, runtime/daemon + durable records. Ordinary transient jobs and daemon recovery outside this session are unchanged. Preserve existing Python callers, session IDs and legacy records; negotiate optional daemon features.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Saved-session toy job reattaches after kernel or daemon restart with same identity/output/exit.
- [ ] #2 Ordinary nonpersistent job remains ordinary.
- [ ] #3 Stale identity never attaches to or stops another process.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Add an explicit Python opt-in (`bash(cmd, persistent=True)`) for local jobs in a saved session. Keep the existing `bash(cmd)` handle, await, interrupt and teardown semantics unchanged. Use the existing session ID from kernel bootstrap, not a new ID or a serialized Python handle. Adapt upstream e8dc89969 behavior to Pi; do not bring over bounded waits or shell browsing/control (PAPI-26).
2. Keep only opted-in jobs outside kernel/daemon transient cleanup. Use a session-scoped durable record keyed by a stable shell ID, with output and a definitive exit result captured independently of the initiating kernel/daemon. On reopening the same session, recover that handle or its completed result without launching the command again. Keep legacy session files readable and unchanged; absent or unusable shell records must not block session restore or trigger a relaunch.
3. Validate process ownership at recovery and before any operation that can signal a process. Use an OS-backed identity-bound handle or an owned supervisor that can act on its own child; a PID or process-group number alone (even after a check followed by racy numeric signaling) is not sufficient. Treat missing, stale, foreign or unverifiable identity as unavailable for live attachment/control. Negotiate optional daemon support through the existing capability handshake; absent capability must leave ordinary startup, resume and `bash()` working and reject unsupported persistence explicitly, not silently run it as transient. Follow schema/map and cross-version test rules for any wire changes.
4. Prove the three acceptance criteria with focused Python runtime and TypeScript kernel/daemon tests. Use a disposable agent directory, session and daemon with an event-gated toy command. Restart the kernel and daemon in separate cases; resume the same session and verify the original job ID, output from both sides of the restart, exact exit result (including completion while disconnected), and no second launch. Verify transient behavior, unchanged legacy session restore, old/new capability combinations where applicable, and stale/missing identity with an unrelated owned sentinel that receives no attachment or signal. Run the touched native test files and repository checks; record supported platform coverage and negative controls. Document opt-in, recovery within the saved session, and clear unsupported-case behavior; add the applicable changelog fragment. No live-daemon restart or PAPI-26 UI/commands.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Slice 1: implement an internal detached shell worker with session/shell-keyed output and completed-result records, plus process-boundary tests proving completion after its launcher exits and no second execution of the same record. This is foundation work only: public bash(persistent=True), live attachment/control, bootstrap/daemon negotiation, and actual kernel/daemon restart acceptance remain for later slices. Ordinary bash stays unchanged; no acceptance criterion is claimed complete.

Slice 1 implemented: internal rlm._persistent_shell worker and completed-result reader. Records bind the supplied saved-session ID and a fresh shell ID, claim execution exclusively, capture output directly on disk, and atomically publish exit/duration/output-boundary metadata. No records authorize live process control. Missing/foreign/malformed/truncated completion is unavailable and read-only, not a relaunch trigger.

Validation (macOS arm64, CPython 3.11.11): from prime-agent-runtime, `uv run python -m unittest test.test_persistent_shell test.test_bash.BashTest.test_await_returns_result -v` passed 6 tests. The 5-test worker suite passed shuffled seeds 17, 43, 91, stopping on first failure. Five disposable-source negative controls each failed its target test (wrong exit, nonexclusive creation, ignored session identity, fatal notification-pipe closure, bypassed path validation). Repository `npm run check` passed, including check:test-policy. Audit prompted direct-child kill/reap cleanup and protected concurrent-worker allocation; orphaned toy cleanup uses its socket gate/deadline rather than an unverified numeric PID. Test output is in this Episode execution log.

Scope/limits: internal foundation only, documented in docs/persistent-shell-worker.md. Direct shell exit snapshot, not yet BashHandle foreground fence or descendant/cancellation semantics. Disk output is unbounded; completed in-memory output uses the existing bounded head/tail buffer. No public persistence opt-in, live attachment/control, daemon wire/startup changes, session migration, runtime activation, or live-daemon restart. All 3 acceptance criteria remain unchecked; actual kernel/daemon restart tests and platform/capability integration remain future slices. No user-facing changelog fragment yet because this checkpoint exposes no supported feature.

Slice 2 code 3d29aa4cd2fe69ce77b6dcb7673a8feed2aa0e1b is published on the same Episode branch. Added internal launch(record): starts a prepared original request in a new OS session with disconnected stdin; the returned Popen is local to the launcher and is not recovered or used as persisted control authority. A fresh interpreter reads the same saved-session/shell record after launcher exit, with exact output/exit and one launch. Ordinary bash(), kernel/daemon startup and legacy session IDs/formats are unchanged.

Accepted review corrections: the toy now flushes first output and announces readiness while the launcher waits on an input gate; the test explicitly releases and awaits launcher exit before releasing second output. This proves ordering across launcher exit only, not kernel/daemon restart. Invalid path cases use a nested store and an outer disposable fixture, so disabling validation cannot write outside that fixture. Worker notification now tolerates absent stdout as well as broken pipes; both inherited-pipe and absent-descriptor launches publish the original completed result. OS-session detachment is checked using the toy's actual OS session, without signaling a numeric ID.

Validation: `cd prime-agent-runtime && uv run python -m unittest test.test_persistent_shell test.test_bash.BashTest.test_await_returns_result -v` passed all 6 tests; the launch/recovery test includes both stdout modes. Five worker tests also passed shuffle seeds 17, 43, 91, stopping on first failure. Three disposable-source negative controls failed their targets: restore absent-stdout error handling, disable start_new_session, bypass session validation using only the corrected fixture. npm run check passed including check:test-policy. Initial test development failed on a malformed newline in the toy command; corrected that fixture before the passing runs. Evidence remains macOS arm64/CPython 3.11.11. docs/persistent-shell-worker.md records the repaired claims and limits.

This is still an internal checkpoint, not public persistence acceptance. All 3 AC remain open. Public bash(persistent=True), session bootstrap binding, identity-safe live attachment/control, capability negotiation, BashHandle fence/descendant semantics and separate disposable kernel/daemon restart cases remain. No runtime activation/restart, PAPI-26, lifecycle mutation, merge or release. Stopping after this slice.

Slice 3 code f6a2ec7fe83a3ff3c4e39ce6d940b9387d52ef79: reached the real saved-session Python path. AgentSession binds the existing saved-session ID and artifact root only for persisted sessions; ephemeral sessions explicitly clear foreign ambient bindings. bash(command, persistent=True) creates a read-only durable handle; recover_shell(original_shell_id) authenticates the original live worker or reads its completed result, without re-executing. Handle shell_id/output()/poll()/await are available; no PID, signal, kill, browsing, bounded-waits or PAPI-26 API. Persistent await cancellation detaches rather than stopping the job. Ordinary bash and its existing transient behavior are unchanged. Worker output/readiness uses separate channels and cannot inherit the kernel protocol stream. No daemon command/event/response/startup change, so no daemon protocol/schema revision or capability negotiation was introduced.

Live identity is a per-request secret and fresh HMAC challenge, not a persisted PID. Completion subscribers also authenticate. Missing, foreign, malformed or unverifiable live identity fails closed and never relaunches. Completion waits are event-driven, with acknowledged subscriptions and disconnect cleanup. A release gate prevents command execution when readiness is interrupted before release; the creating interpreter owns/reaps its local Popen only. Read-only completed results retain original session/shell/output/exit identity. Public type overloads preserve ordinary BashHandle typing; BashResult keeps its original rlm.bash serialization identity for rollback.

Decisive evidence: a benign socket-gated toy flushes first output before readiness, original real python -m rlm.repl kernel shuts down and exits, fresh actual kernel with same saved binding recovers the same shell ID while toy is still gated, then releases second output and obtains exact exit 7 and both output lines. Launch count remains exactly one. Foreign-session and missing-ID recovery leave durable bytes unchanged. Tests also cover subscribed waiter disconnect then reattach, pre-release EOF without execution, an unrelated endpoint unable to authenticate (no wait/control request or command launch), and unbound kernel rejecting opt-in while ordinary bash works. This is kernel-restart evidence, NOT daemon-restart acceptance.

Validation on macOS arm64/CPython 3.11.11: 11 focused native Python tests passed (8 worker tests, 2 new real-kernel cases, ordinary Bash await). Combined 10 worker/new-kernel cases passed shuffled seeds 17,43,91, stopping on first failure. Full host agent-session-recursion.test.ts passed 99/99 with RLM_DEPTH=0; both new cases passed shuffled 17,43,91. Initial host full run had one existing depth assertion failure under inherited subagent RLM_DEPTH=1; no test was weakened. npm run check passed including required test-policy and no final formatting changes. git diff --check passed. Negative controls failed their targets: remove host binding fields, stub production recover() in a disposable source copy, bypass live HMAC verification, bypass release gate. No live runtime restart/activation/release occurred.

Full modified Python test_repl.py was also run: 122 tests, 1 failure and 3 errors. The SAME four old tests fail on exact unchanged-HEAD source overlay: test_import_rlm_defers_the_event_loop_stack, test_sigint_during_the_deferred_boot_stays_fatal, test_papi_14_factory_actions_revalidate_exact_run_while_cell_waits, test_papi_14_inspects_live_factory_graph_while_cell_waits. Existing eager factory/asyncio startup and factory-settings failures are recorded, not skipped or repaired here. Full-suite green is not claimed. Bounded Astra review found launch-guard, cancelled-waiter and typing/serialization issues; corrected them, added gate/disconnect evidence, then reviewer reported no remaining material finding.

Remaining: separate disposable daemon restart and completion-while-disconnected evidence, transient cleanup/stale-record matrix and broader platform coverage. Persistent result currently captures direct-shell exit/byte boundary, not transient BashHandle foreground fencing or descendant cleanup; output on disk remains unbounded. docs/persistent-shell-worker.md records API, transport classification, supported-case limits and baseline failures. All three acceptance criteria remain open, status In Progress unchanged. One bounded slice complete; stopping for owner review, no merge/status/ownership/finalization/cleanup actions.

Slice 4 code af5f96ac08e10c937733777979230f678426cafa: added real isolated daemon stop/start coverage for both a live persistent shell and completion while disconnected. The same saved session restores legacy namespace state; recovery retains the original shell ID, exact before/after output, exit 7 and one launch. Ordinary transient job connection closes and original kernel exits before reopening. Public stale/malformed/foreign/truncated completion recovery rejects read-only; unrelated invalid-proof endpoint receives no wait/control request or execution.

Isolation/entry correction: resident-suite beforeAll pins checkout-local PRIME_AGENT_KERNEL_PYTHON, PRIME_AGENT_KERNEL_VENV (.kernel-venv, distinct from locked development .venv), and PYTHONPATH (runtime/src) in the actual Vitest worker. A dedicated supported bootstrap child alone clears the interpreter override and retains explicit local venv/source; failed preparation stops before daemon launch. Collection alone does not bootstrap. Shared supervisor helper checks pins before launch, scrubs inherited internal/RLM/owner bindings and pins all three after caller overrides; direct and autonomous replacement supervisors retain them. This fixes the unconditional module-guard regression without disabling tests or allowing shared fallback. test:kernel pins preparation source and actual Vitest runner too. Reviewed five-file artifact SHA256 a3aea9e67d9c091281907b60a175d3c7805cfe33085eeb07938da00dd894698f; code commit contains exactly that diff from f6a2ec7fe83a3ff3c4e39ce6d940b9387d52ef79. No daemon wire change.

Fresh validation on macOS arm64/CPython 3.11.11: native pre-test executable, sys.prefix and rlm source-origin probe confirmed checkout-local provenance. Actual entry commands started with caller Python/venv/source pins unset; setup pinned them before testing. Default Vitest list collected 13 selected cases with no bootstrap/daemon. Exact npm run test:process passed 13 default-selected cases; exact npm run test:process-stress passed eight; actual npm run test:kernel -- -t PAPI-25 passed both restart cases. These three entry runs cover all 23 daemon-file cases, not the full multi-file kernel lane (64 other tests name-filtered). Both restart cases passed serial seeds 17,43,91 via npm run test:process -- --tagsFilter=kernel-heavy -t PAPI-25 --sequence.shuffle --sequence.seed=N, stopping on first failure, with zero shuffle failures/retries. Process-boundary trace confirmed all daemon pins and all Python executable/venv/source paths resolve to this checkout. Earlier corrected-isolation full-file run also passed 23/23; worker file passed 8/8 including public unavailable-record matrix and unrelated listener safety. No new worker rerun in entry-only correction.

Causal controls: restoring only the old import-time guard in a disposable copied test failed collection; removing it in the same copy restored 13-case collection. First copied-layout attempt lacked tsconfig.base.json and failed transform before the guard; retained as inconclusive, then corrected the fixture. A separate copied test pointing bootstrap at a missing entry failed the suite hook before any daemon or Python child launched. Earlier empty tag-filter CLI parse failure also remains separately recorded. No production behavior was stubbed for entry checks. Repository npm run check passed after the correction, including required test-policy, types, installer, push-guard (31 cases), browser smoke; Biome applied no fixes. git diff --check passed. Docs retain supported commands, historical evidence and limits.

Incident/provenance limits: earlier pre-global-pin launches were not wholly isolated from the operator's shared kernel bootstrap; observed shared-runtime modifications and owner-corroborated rebuild evidence are preserved. No before snapshot/retained bootstrap log proves the exact prior state or all effects. Corrected evidence is not retroactive isolation proof; no shared-runtime probe, repair or rollback in the correction/publication pass. Existing prepared checkout-local bootstrap venv used, not a fresh-empty-install proof. Graceful disposable shutdown/start is not crash/power, cross-version, other-platform or full Bash/REPL-green acceptance; prior same-baseline failures remain recorded. Direct-shell result/byte boundary, not transient foreground fencing or descendant cleanup; disk output remains unbounded/display bounded. All three AC remain unchecked and status stays In Progress. No new slice, main change, release, live activation/restart, ownership/lifecycle change or cleanup. Stopping after this reviewed publication.
<!-- SECTION:NOTES:END -->

## Comments

<!-- COMMENTS:BEGIN -->
created: 2026-12-05T22:48:00Z

---

Owner review of slice 1 (code f236906a, evidence 3fab569a): accepted as an internal worker foundation only. Six focused passes and negative controls support launch-once and completed-result capture after launcher exit; they do not prove public restart recovery. Before exposure: correct the claim that the existing test proves output was written on both sides of launcher exit, confine invalid-path test data to its disposable fixture, and keep durable result capture independent of an absent launcher stdout stream (or explicitly guarantee a valid stream through the supported launcher). Continue with the saved-session opt-in and existing-job recovery within PAPI-25; preserve transient bash and legacy startup/resume. All criteria remain open. No live-daemon restart or PAPI-26 expansion.

---
<!-- COMMENTS:END -->
