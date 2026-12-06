---
id: PAPI-32
title: Recover elapsed time for an interrupted tool call
status: Ready for Merge
assignee: []
created_date: '2026-11-22T22:18:00Z'
updated_date: '2026-12-06T04:14:00Z'
labels: []
milestone: m-1
dependencies: []
references:
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/8aac8692456c00c01d4e53e60e6d3347a3506559/crates/pa-agent/src/agent_loop/tool_call.rs
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/6cd28f90e2391441850485c94b3ff099f579ef7a/packages/coding-agent/src/modes/interactive/components/ipython-cell.ts
documentation:
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/dfba53a40c277c8341930024b014ffbdaf7e1e68/docs/upstream-feature-inventory.md#daemon-terminal-packaging-and-accounting-findings
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/56b8c2460bfff9a2974eda0983e014dca5a2b8f7/docs/tool-execution-progress.md
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/55f7879bf3d22febe89deb5456aa334d20b17eaf/docs/tool-execution-progress.md
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/4ffe29a24e3357a42b74835bf65d259a08aede22/docs/tool-execution-progress.md
modified_files:
  - packages/agent/src/agent-loop.ts
  - packages/agent/src/types.ts
  - packages/agent/test/agent-loop.test.ts
  - docs/tool-execution-progress.md
  - packages/agent/.changes/papi-32-tool-progress.md
  - packages/ai/src/types.ts
  - packages/coding-agent/src/modes/agent-connection/daemon-agent-connection.ts
  - packages/coding-agent/src/modes/agent-connection/types.ts
  - packages/coding-agent/src/modes/daemon/daemon-protocol.ts
  - packages/coding-agent/src/modes/daemon/daemon-routed-client.ts
  - packages/coding-agent/src/modes/interactive/components/tool-execution.ts
  - packages/coding-agent/src/modes/interactive/interactive-mode.ts
  - packages/coding-agent/test/agent-connection-daemon.test.ts
  - packages/coding-agent/test/daemon-client.test.ts
  - packages/coding-agent/test/interactive-mode-streaming.test.ts
  - packages/ai/.changes/papi-32-tool-progress.md
  - packages/coding-agent/.changes/papi-32-tool-progress.md
  - packages/coding-agent/src/cli/daemon-launch.ts
  - packages/coding-agent/src/modes/interactive/components/ipython-cell.ts
  - packages/coding-agent/test/daemon-launch.test.ts
type: feature
ordinal: 32000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
v0.10.1 records start, heartbeat and elapsed-on-abort. Tool lifecycle/history and event consumers, not new tool execution. Additive data; old transcripts and extension events remain readable.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Start a quiet fixture tool and observe its start and later elapsed progress.
- [ ] #2 Abort then reopen its record to see aborted status and elapsed time.
- [ ] #3 No later ticks after settle.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Trace `tool_execution_start/update/end` in `packages/agent/src/agent-loop.ts` through AgentSession, extension dispatch, and the interactive live and transcript renderers. Use the existing tool call identity and terminal result path. Keep timing additive and independent of tool output; do not relaunch tools, change execution/cancellation policy, or treat every error as an abort.
2. Make elapsed progress observable for a started tool that emits no output. Prefer a monotonic elapsed clock and a bounded per-active-call tick, with a single settlement boundary that stops ticks on success, failure, and abort. Do not manufacture partial results or confuse timing-only updates with extension output. Preserve current event names, required fields, and legacy consumer behavior. If a daemon wire change is necessary, follow its capability/schema and mixed-version rules; do not make timing a startup dependency.
3. Carry the final elapsed value and explicit aborted outcome through the existing durable Pi session record for the same call. Reopen via the normal reader and show the stored values without re-executing the tool or inferring duration from the current clock. Transcripts without timing retain their current behavior; no migration or history rewrite.
4. Add focused regressions in the existing agent-loop and coding-agent session/consumer suites, using a quiet gated fixture, deterministic time, and the public event and normal save/reopen paths. For AC1 assert start and increasing elapsed progress without tool output; for AC2 abort after measurable elapsed time and reopen from disk in a fresh session reader to assert the same call's aborted state and fixed elapsed time; for AC3 advance past settlement on success, failure, and abort and assert no later timing ticks. Also cover a legacy transcript and existing extension handlers/real partial updates. Prove the regressions fail with the relevant behavior removed, run modified suites from their package roots with multiple shuffle seeds for timer/ordering coverage, and run `npm run check` and `npm run check:test-policy`. Record the precise evidence and update applicable session/event docs and changelog fragments; no release or wider parity claim.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Slice 1: expose monotonic elapsed progress for active tool bodies from the local agent loop, separate from partial output. Test quiet execution and tick cleanup on success, failure, and abort. Session persistence and interactive display remain follow-up work.

Slice 1 pushed as 56b8c2460bfff9a2974eda0983e014dca5a2b8f7. The opt-in local agent-loop callback reports monotonic elapsed time without fabricating partial tool output. Quiet fixture observes start and 1000/2000 ms progress across a wall-clock change (AC1, local API), with no new reports after success, tool failure, or abort (AC3, local API). The agent-loop suite passed 38/38 on shuffle seeds 32 and 73 using npx tsx ../../node_modules/vitest/dist/cli.js --run test/agent-loop.test.ts --sequence.shuffle --sequence.seed=<seed> from packages/agent. Removing callback delivery failed all 3 new cases. npm run check and npm run check:test-policy passed. AC2 and product-level live/reopen display remain open; no daemon/schema change.

Slice 2 review candidate: 55f7879bf3d22febe89deb5456aa334d20b17eaf. Standard interactive tool panels show increasing elapsed time for a quiet tool. An interrupted tool result records the same call’s outcome and monotonic elapsed time, and reopening from disk renders that fixed duration without running the tool again. The in-process VirtualTerminal journey checks quiet start at 0.0s, increase to 1.5s without partial output, abort at 1.5s, no further progress, fresh disk-backed reopen, unchanged original JSONL, and legacy error display without timing. Isolated negative controls for running elapsed, live abort display, and restored abort display each failed at the expected assertion. The agent-loop suite covers settle on success, failure and abort, including an existing real partial update and abort during update flush. Existing tool event and extension hook envelopes are unchanged. Daemon protocol 7/schema 34 negotiates optional tool_result_interruption; fake transport tests cover both mixed-version directions and expected failures with the capability gate or live event dispatch broken. No live or previous daemon binary was started. From packages/agent run `npx tsx ../../node_modules/vitest/dist/cli.js --run test/agent-loop.test.ts --sequence.shuffle --sequence.seed=<32|73>` (38/38 each). From packages/coding-agent use the same runner and seeds with `test/interactive-mode-streaming.test.ts` (9/9 each), or with `test/agent-connection-daemon.test.ts test/daemon-client.test.ts` (155/155 each). `npm run check`, `npm run check:test-policy`, and `git diff --check` passed. Evidence is for review; status is unchanged.

Bounded revision candidate: 4ffe29a24e3357a42b74835bf65d259a08aede22 (parent 55f7879bf3d22febe89deb5456aa334d20b17eaf).

1. The default self-rendered IPython cell bypassed the generic panel timer. The default renderer now shows quiet live elapsed time and the same recorded abort duration after fresh disk reopen. The public InteractiveMode/VirtualTerminal regression with a deferred fixture executor and real session JSONL was RED on the original cell row (no 0.0s running status). GREEN proves 0.0s to 1.5s with no partial updates, one abort signal and one execution, fixed aborted 1.5s live and after reopen even after advancing five seconds, unchanged JSONL, and untimed legacy error. The generic panel test stays in place; custom renderer and tool event/cancellation paths are unchanged.
2. The exact-schema startup check rejected schema 33 despite matching app and protocol. Schema 34 startup and the stale replacement recheck now also accept the exact schema 33 fingerprint with revision 33 when app and protocol match. Existing timing capability negotiation is unchanged, so the absent capability does not prevent reuse and recovered timing degrades. The production ensureInteractiveDaemonRunning regression with a disposable socket peer was RED with StaleDaemonError; GREEN reuses the peer without any list/shutdown command. Mismatched app, protocol, fingerprint, or numeric revision still reject busy peers without shutdown. No broader or reverse startup compatibility is claimed.

Validation: `npm run check`, `npm run check:test-policy`, `git diff --check` passed. In packages/coding-agent use `npx tsx ../../node_modules/vitest/dist/cli.js --run --sequence.shuffle --sequence.seed=<32|73>` with `test/interactive-mode-streaming.test.ts test/interactive-mode-status.test.ts test/ipython-cell-preview.test.ts test/event-row-hierarchy.test.ts test/conversation-click-regions.test.ts test/daemon-launch.test.ts test/daemon-client.test.ts test/daemon-routed-client.test.ts test/agent-connection-daemon.test.ts test/daemon-supervisor-launch.test.ts` (285/285 each). In packages/agent use the same runner and seeds with `test/agent-loop.test.ts` (38/38 each). No actual Python kernel, provider, installed runtime, live daemon restart, or older daemon binary was tested. This is review evidence; lifecycle unchanged.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
The default IPython cell and standard tool panels show quiet elapsed time and recover the same fixed abort duration on disk reopen, without replaying the call. The schema 34 client reuses the exact schema 33 daemon when app and protocol match and degrades recovered timing when unsupported. Public-path regressions and affected checks passed for the review candidate; no live runtime or old binary was exercised.
<!-- SECTION:FINAL_SUMMARY:END -->
