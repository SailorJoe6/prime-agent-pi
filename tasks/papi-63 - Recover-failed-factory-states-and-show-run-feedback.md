---
id: PAPI-63
title: Recover failed factory states and show run feedback
status: Ready for Merge
assignee: []
created_date: '2026-11-26T20:37:00Z'
updated_date: '2026-12-06T08:29:00Z'
labels: []
milestone: m-1
dependencies:
  - PAPI-13
references:
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/033eea1705c5ae953fe7cd7a5e7e7c45317e0dfe/CHANGELOG.md#L218-L220
  - https://github.com/PrimeIntellect-ai/prime-agent/pull/3631
  - https://github.com/PrimeIntellect-ai/prime-agent/pull/3713
documentation:
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/dfba53a40c277c8341930024b014ffbdaf7e1e68/docs/upstream-feature-inventory.md#factory-workflows-sessions-and-terminal-controls
modified_files:
  - prime-agent-runtime/src/rlm/factory.py
  - prime-agent-runtime/test/test_factory.py
  - docs/factory-definitions.md
  - packages/coding-agent/.changes/papi-63-factory-resume.md
  - prime-agent-runtime/src/rlm/factory_spec.py
  - prime-agent-runtime/test/test_factory_spec.py
  - prime-agent-runtime/src/rlm/__init__.py
  - packages/coding-agent/src/core/agent-session.ts
  - packages/coding-agent/src/core/keybindings.ts
  - packages/coding-agent/src/core/messages.ts
  - packages/coding-agent/src/core/rlm-runtime.ts
  - packages/coding-agent/src/modes/interactive/components/factory-page.ts
  - >-
    packages/coding-agent/src/modes/interactive/components/subagent-summary-line.ts
  - packages/coding-agent/src/modes/interactive/interactive-mode.ts
  - packages/coding-agent/test/agents-view-mode.test.ts
  - packages/coding-agent/test/interactive-mode-command-usage.test.ts
  - packages/coding-agent/test/suite/agent-session-queue.test.ts
type: feature
ordinal: 63000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Track the v0.10.1 refinements to baseline named factory runs and terminal feedback.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Resume re-admits the selected failed entry; dead workers can be replaced once. Run-qualified names and pause details distinguish concurrent runs.
- [ ] #2 Report run milestones and paused counts, surface factory children in the Agents view, and support the added navigation aliases alongside configured controls.
- [ ] #3 Refinement-off blocks all factory execution, including library selection; resident states reject retries.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Use upstream v0.10.1 (8aac8692456c00c01d4e53e60e6d3347a3506559) as the behavior reference, not a port of its scheduler or Rust TUI. Build on Pi’s named selection and scoped executor (PAPI-12/13) and existing terminal page (PAPI-14). No restart persistence or later release features.

1. Recovery and guards (AC 1, 3). In the existing Python executor, make Resume after escalation re-admit the selected failed entry without replaying settled predecessors or touching another run. Preserve the existing non-error pause/resume path. Match #3631/#3632 for a confirmed dead worker: retire the exact stale child through the supported cleanup path and replace it once; do not classify ordinary task failures as worker death or loop on replacement death. Preserve run-qualified child labels and expose actionable run/state pause details. Reuse the live refinements setting at execution entry before stored or library lookup/admission; refusal starts no children and writes no state. Reject unsupported resident retries during validation without disabling normal task retries. Use provider-free Python fixtures through supported run/resume/status/watch and definition paths: concurrent runs, fail/resume/re-pause, one replacement and no second replacement, stored/library refusal and enabled control, and resident retry rejection.

2. Feedback and navigation (AC 2). Deliver paused/failed/finished and limit milestones quietly to the owning session without polling, following #3713 (later pauses after Resume notify again). Feed existing Activity/Agents surfaces with separate running and paused counts and actual factory child rows scoped to the owning run/session. Add Left/Right fallback behavior to the existing factory page’s back/confirm actions; a configured binding wins, and ordinary navigation and selected-run action scope remain unchanged. Use provider-free tests of actual owner notice routing and terminal input/render paths: distinct runs/owners, re-pause, running/paused counts and child visibility, default arrows plus rebound keys, and no action on a different run. Prefer existing host and roster seams; if daemon wire changes are needed, follow the repo’s negotiated compatibility/test rules and keep older clients usable.

3. Update relevant factory help/docs and a changelog fragment for visible changes. Run every changed focused suite plus relevant baseline regressions; use deterministic failure/death fixtures and negative controls that show the new checks fail without the behavior. Run npm run check and npm run check:test-policy. Record what was proven and distinguish fixtures from live UAT.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Resume slice: an escalated failure from the selected run now retries the same logical entry; a second failure pauses again, and success releases downstream work using the new output. Settled predecessors and other runs are untouched. Provider-free factory/definition suites: 32 passed normally and with shuffle seeds 17, 42, 63. Negative control: the old executor never re-admitted the failed draft after Resume. No live UAT. Dead-worker replacement, execution guards, and run feedback/navigation remain; no AC marked complete.

Resume review correction (#3631, upstream v0.10.1): retry only the failed foreach item in the same entry; keep completed answers, original live children, and pending items. A provider-free run/resume/watch regression fails on 8929fd751 (Resume starts the completed preface instead of failed body) and passes with the fix. The original live child handle remains active and its output, the earlier completed output, the retried output, and the pending item output all reach the successor in order. 33 factory/definition tests passed normally and with shuffle seeds 17, 42, 63. No live UAT; no acceptance criteria changed.

AC1/AC3 checkpoint: validated the existing live Factory-off guard before stored or library selection. Disabled run calls reach neither selection nor the host, create no run, and leave stored/library bytes unchanged; both sources run when enabled. Shared DAG/machine validation now rejects positive retries for resident states (matching released v0.10.1), retains explicit zero, and accepts positive task retries. The existing public task retry and foreach Resume regressions still pass. Concurrent runs use run-qualified child names, and the selected run exposes its ID, failed state and failure reason while the other stays running. Negative controls exposed the old resident validation gap and failed when the execution guard or failed-state detail was removed. 35 provider-free tests passed normally and with seeds 17, 42, and 63; npm run check and npm run check:test-policy passed. No live UAT.

Dead-worker comparison (released v0.10.1 8aac8692; #3631 8d58e5b6f, #3632 d356a1c69): upstream relies on distinct child worker processes and a dead-worker delete route. Pi creates child AgentSession runtimes inside the same DaemonMode worker as the parent (daemon-mode.ts admitRlmSubagentRuntime); loss of that worker also removes the in-memory Factory executor. Pi delete already performs exact-child local cleanup without a child daemon handshake. No exact, independently dead worker signal exists on Pi collect. No automatic replacement was added or tested; ordinary task failures were not relabeled infrastructure failures. A child Python REPL exit is a distinct, potentially recoverable event, not proof of task death. AC1 remains open for review of applicability; terminal feedback/navigation was not started.

AC3 review correction: Factory opt-in and the global PAPI-17 Harness refinements preference are separate. With Factory enabled, factory.run rereads live global settings and refuses on harnessRefinements=false before resolving harness state or selecting either a saved or MACHINE.md library definition. The regression fails on 98bf4a725 by reaching harness resolution; fixed tests show no run or child admission and unchanged files, then successful runs through both sources when only Harness refinements returns to on. Separate Factory-off test keeps refinements on. Resident validation, ordinary retries, concurrent identity and pause details, and foreach Resume regressions remain green. 36 provider-free tests passed in normal order and with shuffle seeds 17, 42, and 63; npm run check and npm run check:test-policy passed. No live UAT.

AC1 source applicability (not a runtime recovery claim): released v0.10.1 (8aac8692456c) #3631 (8d58e5b6f) re-collects and replaces an independently reachable child worker at most once; #3632 (d356a1c69; crates/pa-daemon/src/supervisor/routing.rs:551,1039) checks process liveness and tombstones a dead worker without sending it a kill handshake. Pi admits child AgentSessions through the same DaemonMode as the parent (packages/coding-agent/src/modes/daemon/daemon-mode.ts:2856–2944); worker loss also removes the Factory executor. Exact parent/child delete records the local tombstone before disposal and sweeps jobs and artifacts (:2661–2727). Child REPL process exit (core/kernel/repl-manager.ts:635–647) and explicit session close are not evidence of unexpected child AgentSession death. No new death inference, process isolation or automatic replacement was implemented or tested; AC1 remains open for review.

AC2 (released v0.10.1 #3713, 0487afe9d): Python sends run-qualified pause (including limits and pauses after Resume), failure and finish milestones without polling or blocking execution. Existing session-local notice admission delivers only to the owner and does not schedule autonomous continuation. Factory children use the existing RLM roster and suppress synthesized per-child terminal notices in favor of run feedback. The attached Activity view counts running and paused runs separately; the Agents renderer shows actual child session rows scoped to their owner rather than fabricated per-run summaries. Left/Right back/confirm aliases respect configured primary controls and preserve selected-run targeting. No daemon wire change. Provider-free regressions exercised public Factory run/resume and exact milestone payloads (37 tests normal and seeds 17/42/63), real ReplKernelManager/AgentSession frame routing with two owners (normal and three shuffle seeds), actual terminal render and input (111 tests across Agents and command-usage files), and the named Factory/IPython baseline (7 tests, including real Python with a faux provider). The Python notice test failed without the sender; the routing test failed without the handler. Bash notice baseline files passed. The broader targeted routing run had one unrelated S6 auto-refine failure (missing auto_one), independently reproduced on untouched fd384a157. npm run check and npm run check:test-policy passed. No live UAT.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
AC1 — Scoped Resume re-admits only the selected failed entry/item, retains completed work and existing live handles, and re-pauses on repeat failure. Concurrent runs keep distinct child names and actionable run/state details. The original dead-worker replacement clause is retained. Source-based N/A for Pi’s shared DaemonMode process: losing the worker also removes the Factory executor, unlike the independently supervised upstream child worker (#3631/#3632); compare daemon-mode.ts admitRlmSubagentRuntime and deleteRlmSubagentRuntime, and independent review sub-1139d4bd. No replacement was implemented or tested; applicability remains for review.

AC2 — Owner-only milestones, Activity running/paused counts, scoped Agents child rows, and configured-key precedence with Left/Right navigation have provider-free fixture evidence. No live UAT.

AC3 — Separate live Factory and global Harness refinements guards refuse stored and library runs before lookup/admission without changes. Positive resident retries are rejected while explicit zero and ordinary task retries still work. Provider-free fixtures passed.
<!-- SECTION:FINAL_SUMMARY:END -->
