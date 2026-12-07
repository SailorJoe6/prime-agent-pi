---
id: PAPI-27
title: Bound slow Python cells and report outcome
status: In Planning
assignee: []
created_date: '2026-11-22T22:18:00Z'
updated_date: '2026-12-07T21:28:00Z'
labels: []
milestone: m-3
dependencies: []
references:
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/f07099812c4a025c68b35218d25df870bf0d67f3
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/29ab2a32f1f8f2663f51ea7cb108256cc131b2bc
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/6cd28f90e2391441850485c94b3ff099f579ef7a/packages/coding-agent/src/core/tools/ipython.ts
documentation:
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/dfba53a40c277c8341930024b014ffbdaf7e1e68/docs/upstream-feature-inventory.md#python-shell-and-durable-session-control
type: feature
ordinal: 27000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
v0.10.2 cell watchdog advisory kept result, superseded by v0.10.3 bounded cell; ipython tool/REPL manager/settings. Do not ticket obsolete warn-only default separately. Internal transport timeout is not a model contract; preserve ipython/replay, review Pi timing compatibility. Preserve existing Python callers, session IDs and legacy records; negotiate optional daemon features.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A short cell returns normal result.
- [ ] #2 Configured per-call overrun gets actionable timeout and cooperative interrupt preserves earlier variables.
- [ ] #3 Uncooperative fixture forces recovery and next cell works.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
## Scope and source evidence
Adapt released v0.10.3 bounded Python-cell behavior under docs/product-contract.md, preserving the three existing ACs. Release v0.10.3 is efb25e2be62507f8a13a157545d031da213abac9; f07099812c4a025c68b35218d25df870bf0d67f3 (obsolete after-the-fact advisory) precedes 29ab2a32f1f8f2663f51ea7cb108256cc131b2bc (interrupt at limit), which is in that release. Relevant released evidence: crates/pa-core/src/tools/ipython.rs, kernel/manager/{requests,execution}.rs, session_engine/runtime_wiring.rs, settings/{types,manager}.rs and tests/kernel_cell_timeout.rs. These were inspected, not executed.
Pi baseline inspected: fe5c8d6a9d07e5f2a330c0162bb85c09ccfa9ae8. The existing ipython tool is sequential; ReplKernelManager already serializes requests, sends ID-targeted interrupts, waits 1000ms before force-settling an unresponsive abort, and retains active ownership until done. The provisioner already kills/recreates kernels and bootstraps/restores snapshots. Reuse these seams, not a second watchdog/recovery framework. Do not implement the v0.10.2 warn-only advisory.

## Configuration and compatibility
1. Add optional integer `timeout` seconds to the existing `ipython` schema without renaming the tool or making old `{code}` records invalid. Normalize numeric direct inputs as released: truncate and clamp 1..180 seconds; omitted/non-numeric uses the session default. Add `pythonCellTimeoutMs` to SettingsManager: default 60000ms; 0 disables the session limit, including per-call overrides; positive configured milliseconds replace the default without the per-call 180s ceiling. Validate invalid/negative/non-finite inputs consistently and avoid JavaScript timer overflow, not an accidental near-immediate timeout.
2. Pass the resolved session default explicitly from AgentSession._buildRuntime to the built-in tool; pass an effective optional cell timeout to the manager only for user tool cells. Leave unconfigured exported tool factories, direct manager callers, bootstrap, restore, snapshot and namespace operations on their existing semantics/internal bounds. Do not apply the new default to every manager.execute call.
3. Proposed Pi adaptation for Root review, not an implemented guarantee: arm normal AgentSession-built tools in inline/headless and daemon-backed paths; leave unconfigured direct factories/manager calls unbounded. Rust exempts daemonless sessions because it lacks a background completion lane. Pi evidence beyond registration at the inspected baseline: prime-agent-runtime/src/rlm/bash.py:_notify_background_completion waits result, process reap and the creating-cell completion barrier before bash.completed; awaited/consumed results suppress notices. _notify_result_consumed sends bash.consumed before the reading cell's done. AgentSession._admitKernelNotice -> _promptInjectedMessage queues steering while busy and resumes idle, returning after admission; _withdrawAsyncBashCompletionNotice withdraws only queued matching pid+command notices. modes/print-mode.ts uses InProcessAgentConnection.waitForHeadlessCompletion(waitForRlmQuiescence:true); AgentSession.waitForRlmQuiescence checks isSessionActive, including manager.hasBackgroundWork, before print-mode disposal. The inspected test/suite/agent-session-queue.test.ts #2068 and regressions/2053-background-bash-passivation.test.ts cover delivery/withdrawal intentions; none was run here. These actual paths support using the existing normal-session lane rather than adding a dispatcher or daemon-mode flag; they are source evidence, not qualification of every mode. Unsupported raw runtimes/factories are not presumed to have this lane. Preserve P21 cwd/ordinary Bash behavior separately; retain existing P24 yield_after opt-in/fallback/result semantics. Preserve P25/P26 persistent waits/catalog recovery. A bounded user cell is not permission to background it or run a second cell beside it.

## Execution and outcome
4. Extend ExecuteOptions/ExecuteResult in kernel/shared.ts and the existing manager execution path with optional per-user-cell deadline/provenance, without changing status unions, request IDs or the Python JSON-lines protocol. Start the limit at request dispatch, excluding lazy boot, queue wait and repair/bootstrap. All dispatched cell wall time counts, including awaits of host requests, ordinary Bash and persistent shells; do not pause the clock around these awaits. Keep internal operation deadlines separate. In prime-agent-runtime/src/rlm/repl.py, host_request removes its pending future on cancellation and _resolve_host_reply drops late replies; manager.startHostRequest runs the admitted host handler independently. Interrupting the Python await does not roll back or necessarily cancel an already-admitted host operation. Report uncertain external effects and never automatically replay them. On expiry send the existing request-ID-targeted interrupt and use the existing 1000ms grace; a blocked stdin/interrupt write must not postpone settlement. Clear timer/listener resources on every completion/error/abort path; stale timers/late done must never affect a newer request.
5. Cooperative done: keep the same kernel and previous variables, collected stdout/stderr/media/diffs/message metadata. There is no rollback of partial Python or external effects. Return an error that identifies the actual elapsed limit and advises short cells, asyncio tasks/to_thread for suitable Python work, bash handles for shell work, and the optional larger per-call limit. Replace the unhelpful bare KeyboardInterrupt traceback in model-facing timeout text, while retaining raw error details. A cell already completed successfully stays successful even at the deadline; ordinary Python errors remain ordinary errors.
6. Uncooperative force-settlement: while the execution remains active after grace, return its timeout result and have the tool use the existing provisioner.kill path before another tool cell can reuse it. Record kernel reset/state-loss explicitly; recreate/bootstrap lazily on the next call, never rerun the timed-out cell. Reuse existing saved-namespace restore and P26 catalog binding; distinguish live state lost from any later best-effort saved state actually restored. Do not delete snapshots/records or claim a full live-state restoration. Preserve session and shell IDs. Cooperative completion must not trigger kill. User cancellation, including during timeout grace, wins: ordinary aborted result, no timeout teaching text or timeout-triggered automatic kill; preserve existing interactive busy-kernel Wait/Kill choice and headless busy error. For ordinary Bash, bash.py:BashHandle.__await__/_wait_owned retain completion-waiting until success or this explicit cell interruption; a first-owned await kills and confirms group exit on cancellation, while awaiting a released handle only detaches. _bounded_wait remains opt-in with unchanged no-notifier fallback. persistent_shell.py:PersistentShellHandle._wait closes only the wait socket on cancellation, not the durable worker. PAPI-27 must not synthesize a BashSnapshot, enable yield_after, or park/background a cell at its time limit. Forced kernel teardown still uses the existing ordinary-child reaper, never persistent-shell stop/deletion; next bootstrap rebinds the same durable catalog. No new daemon wire command/event/capability is expected. If implementation discovers a required wire change, classify/gate it and follow the repository compatibility-map/schema/cross-version rules rather than silently widening the protocol.

## Focused implementation evidence
7. Extend existing module suites, not one file per issue: repl-kernel-abort.test.ts for deadline/grace/order behavior, ipython-provisioner.test.ts for tool/reset/bootstrap results, settings-manager.test.ts for settings. Use process-boundary evidence for the three ACs: short result; earlier x=41 survives an interruptible overrun and next cell returns 42 with prior stdout retained; a genuine isolated uncooperative runtime fixture outlives interrupt, is killed, and a subsequent cell works without re-executing the old cell. Cover timer cleanup/completion race, user-abort-during-grace, output/ID attribution, default/override/disabled behavior and a blocked request write. Prefer existing real-runtime test setup plus event-gated protocol fixtures where needed; do not substitute assertions about a mock's own return values for these outcomes.
8. Exercise the built-in AgentSession tool through test/suite/harness.ts and the offline faux provider to prove effective settings/tool arguments, timeout error delivery and saved transcript reload with old code-only calls/results. Use owned temporary config/artifact/catalog roots, port 0 and concrete runtime-start/interrupt/process-exit/completion events. For persistent-shell compatibility, prove a cooperatively interrupted persistent wait detaches without stopping its worker, then force kernel recovery and recover the same saved shell ID/catalog outcome; ordinary owned first-await Bash cancellation must retain its existing kill semantics. No real credentials/provider APIs, qualification storage, shared live daemon or existing Episode resources.
9. Keep tests unconditional/self-contained using the project's Python environment and existing kernel CI job, not a developer's home venv or conditional skip. Use fake clocks for deadline ordering and event/deferred gates for process readiness; no sleeps, readiness polling, retry-to-green or broad policy exclusion. Close owned processes/sockets and restore globals/env/timers in finally. For each changed test prove meaningful production RED by temporarily disabling the covered behavior, restore production, then GREEN. Run every changed test directly from packages/coding-agent with `npx tsx ../../node_modules/vitest/dist/cli.js --run <exact-file>`; repeat affected ordering/process suites with multiple shuffle seeds, stopping at the first failure. Run `npm run check:test-policy` and full-output `npm run check` after code changes. Run only any changed Python test module through the runtime's uv environment. No code/test execution is required merely to publish this plan.

## Documentation and boundary
10. Update the existing RLM/tool/settings guidance and packages/coding-agent/.changes fragment for default/override/disable, interrupt versus user abort, partial effects and forced reset/recovery. Keep timeout guidance consistent with P21/P25/P26; no automatic end-turn/background-cell policy. Record actual validation/compatibility evidence and unresolved gaps in this native task during later authorized implementation. No P28, P133/P134/P135/P136, P83, residency redesign, environment fleet, release/version bump, installation/activation/restart, merge, abandonment or cleanup work. Implementation techniques above remain revisable means, not added ACs.

Planning is the current checkpoint. Root reviews this published plan before any later conditional isolated-Episode readiness; dependency isReady is not semantic readiness or allocation authority. No Episode or implementation is created by this plan.
<!-- SECTION:PLAN:END -->
