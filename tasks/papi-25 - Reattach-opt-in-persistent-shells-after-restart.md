---
id: PAPI-25
title: Reattach opt-in persistent shells after restart
status: In Progress
assignee: []
created_date: '2026-11-22T22:18:00Z'
updated_date: '2026-12-05T22:56:00Z'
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
  - prime-agent-runtime/src/rlm/_persistent_shell.py
  - prime-agent-runtime/test/test_persistent_shell.py
  - docs/persistent-shell-worker.md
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
<!-- SECTION:NOTES:END -->

## Comments

<!-- COMMENTS:BEGIN -->
created: 2026-12-05T22:48:00Z

---

Owner review of slice 1 (code f236906a, evidence 3fab569a): accepted as an internal worker foundation only. Six focused passes and negative controls support launch-once and completed-result capture after launcher exit; they do not prove public restart recovery. Before exposure: correct the claim that the existing test proves output was written on both sides of launcher exit, confine invalid-path test data to its disposable fixture, and keep durable result capture independent of an absent launcher stdout stream (or explicitly guarantee a valid stream through the supported launcher). Continue with the saved-session opt-in and existing-job recovery within PAPI-25; preserve transient bash and legacy startup/resume. All criteria remain open. No live-daemon restart or PAPI-26 expansion.

---
<!-- COMMENTS:END -->
