---
id: PAPI-33
title: Show elapsed time on each running tool card
status: Done
assignee: []
created_date: '2026-11-22T22:18:00Z'
updated_date: '2026-12-07T09:27:00Z'
labels: []
milestone: m-3
dependencies: []
references:
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/b8591c5a1a30d81e4f7671790883b46a0a79e7fb
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/6cd28f90e2391441850485c94b3ff099f579ef7a/packages/coding-agent/src/modes/interactive/components/ipython-cell.ts
documentation:
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/dfba53a40c277c8341930024b014ffbdaf7e1e68/docs/upstream-feature-inventory.md#commands-installation-and-terminal-controls
  - docs/tool-card-timing.md
modified_files:
  - packages/coding-agent/src/modes/interactive/components/tool-execution.ts
  - packages/coding-agent/test/interactive-mode-streaming.test.ts
  - docs/tool-card-timing.md
  - packages/coding-agent/.changes/papi-33-tool-card-timing.md
  - packages/coding-agent/src/core/tools/edit.ts
  - packages/coding-agent/src/modes/interactive/interactive-mode.ts
type: feature
ordinal: 33000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
v0.10.3 per-running-card elapsed time. Interactive built-in tool cards. Keep custom renderers, legacy details and completed cell duration; existing live starts suffice, no hard dependency on durable timing.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A silent tool’s card advances before any output.
- [x] #2 Concurrent calls show their own durations.
- [x] #3 Settling freezes/removes the live clock and preserves Pi’s completed rendering.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Establish the baseline in the interactive UI against upstream b8591c5a1a30d81e4f7671790883b46a0a79e7fb. Pi already records a monotonic start on each ToolExecutionComponent from tool_execution_start and renders elapsed text in the default header and built-in IPython summary. Reuse that work and the existing working pulse. Trace pending cards by toolCallId through start, partial output, result, and existing interruption/view cleanup. Fix only demonstrated gaps: a silent running card must repaint without output, and time must come from that card’s own start, not the turn, first output, or spinner frame. If the current pulse misses a live built-in card, extend its eligibility rather than adding a timer per card.
2. Keep the existing built-in layout and lifecycle. End live ticking when the card settles; preserve the existing completed and error layouts, IPython result durationMs and frozen abort display. Keep the live value visible with a normal-width long preview where the current layout clips it. Leave queued and replayed cards without a live start non-ticking, and leave custom renderer contracts and legacy detail shapes alone. No daemon/protocol, persistence, or background shell lifetime change.
3. Extend the existing interactive-mode streaming and relevant card coverage using faux events, deferred completion and fake time. Read the rendered terminal: a quiet call advances before any output; two staggered overlapping calls show independent times; settling one stops its live display while the other advances; final cell duration and existing interruption/custom/legacy rendering remain intact where touched. Start with baseline evidence and show the new checks fail when the changed behavior is removed. Run each modified test file from its package, focused shuffle seeds for timing/order, npm run check and npm run check:test-policy. Add a coding-agent changelog fragment for any visible change.

Execution checkpoint: the built-in edit self-shell was the only demonstrated missing live clock. Its live-only timing row now reuses the shared repaint and per-call start. Bash/IPython required no runtime edits. Candidate documentation and regression evidence are in docs/tool-card-timing.md and interactive-mode-streaming.test.ts; no further slice is started.

Accepted-review correction checkpoint: restrict the extra edit row to stock renderer identity and a separately confirmed execution-start timestamp. Keep inherited-metadata SDK renderer overrides unchanged; argument snapshots, updates and completion do not start the new edit clock. Preserve existing other-tool/custom context and verify start-during-load ordering. Narrow timing documentation to execution-event receipt. Revision validation is reported in Implementation Notes; candidate awaits Conversation review.

Accepted loading-interval correction checkpoint: retain the first locally observed execution-start timestamp by call ID across asynchronous card/renderer loading, using it only for the new stock edit row. Extend the existing rendered snapshot/load regression to include time after start and before loader completion; preserve snapshot/custom rendering, settlement and unrelated clocks.

Accepted subscription-queue correction checkpoint: capture the UI-local execution-start receipt timestamp before ordered subscription processing, carry it through the existing session-generation check and renderer loading, and apply it only when the queued event runs. Keep card state changes ordered. Add a deterministic rendered regression through the actual subscription listener with deferred argument rendering, verify removal of receipt capture reproduces the undercount, and preserve custom renderers, snapshots, settlement and unrelated clocks.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Baseline 05dde4284efe809ce6f90f1853debd0cc13d67d2 already records per-card monotonic starts, refreshes default headers during render, and invalidates IPython timing cache before lookup. Existing PAPI-32 terminal coverage exercises silent ticking and frozen abort/reopen. This slice adds staggered overlapping built-in card event/render coverage and settlement evidence; no runtime change is justified unless those checks expose a gap. The first test command could not find worktree dependencies; linked the existing local node_modules for native validation.

The new baseline table exposed one concrete gap: built-in edit uses renderShell=self and had no running timing row. Added a live-only edit header in ToolExecutionComponent.render, using the existing start/pulse; shifted child click regions for the added row. Completed/error layout and custom edit shells without built-in metadata remain unchanged. Bash and IPython already passed. Negative control: disabling the added live row makes the edit case fail at running 1.5s while bash/IPython and custom-shell checks pass. No protocol/timer/persistence changes.

Validation: interactive-mode-streaming.test.ts passed all 14 tests with shuffle seeds 33 and 2033; npm run check passed, including check:test-policy, type checks, installer, push-guard and browser-smoke checks. The added edit live-row negative control failed as expected, then was restored. Read-only review found no default-path defect and suggested restricting the extra row to the self-render shell; that guard was added and the full 14-test file plus npm run check passed again. Evidence logs: /tmp/papi-33-validation-463c41d3. Concurrency coverage drives start/update/end events against real rendered cards at 80 columns; existing PAPI-32 virtual-terminal tests supply quiet pulse and abort/reopen coverage. No live-provider or manual TUI proof is claimed.

Accepted-review correction: the extra edit row now requires the actual stock renderCall/renderResult pair, tracked by renderer identity rather than inherited replay metadata. SDK definitions overriding either renderer retain their layout. The new row uses a separate confirmed-start timestamp. Snapshot restoration preserves legacy renderer executionStarted context but does not confirm an edit clock; only tool_execution_start confirms it. Argument updates/completion do not promote snapshot inference. Actual start during asynchronous renderer loading remains handled. Documentation limits timing to event receipt, without remote/durable timing claims. No daemon wire, persistence, background-shell clock or unrelated renderer change.
Validation: all 18 tests in interactive-mode-streaming.test.ts passed directly with shuffle seeds 33 and 2033; npm run check passed including check:test-policy. Negative controls: restoring metadata-based row eligibility and confirming snapshot inference failed both SDK override regressions and the snapshot regression; using the inferred timestamp for the confirmed row failed the fresh-start elapsed assertion. Restored production code after each expected failure. Reproduction commands are in docs/tool-card-timing.md; logs /tmp/papi-33-revision-463c41d3. No live-provider/manual TUI validation claimed.

Accepted independent finding on e1dd00d945f398f3c334b6f45b06acb92b465f05: the previous start-during-load case proved activation but did not advance time between start and loader completion. Replaced the existing started-call Set with a timestamp Map, recording the first observed monotonic start before awaiting card creation. The component consumes that timestamp only for confirmedExecutionStartedAt; legacy executionStartedAt and snapshot inference remain unchanged. The rendered regression now waits 1250ms after execution start before releasing the loader and expects 1.3s immediately, then 1.8s after another 500ms. No wire, persistence, pre-attach or background-shell changes. Documentation and changelog clarify renderer loading time.
Validation: all 18 interactive-mode-streaming.test.ts tests passed directly with shuffle seeds 33 and 2033; npm run check passed, including check:test-policy. Negative control replacing confirmedExecutionStartedAt with loader-time performance.now() failed only the start-during-load case (0.0s instead of 1.3s; 17 others passed). Restored production behavior; all 18 tests passed again with seed 2033. Logs /tmp/papi-33-loading-463c41d3. No live-provider/manual TUI proof claimed.

Accepted independent finding on 0106e018bbe6cbd9ed4c851779167b4c13c9f022: an earlier argument event can await its renderer while the UI receives tool_execution_start; recording time only when handleEvent runs omits that subscription queue interval. The subscription now captures performance.now() at receipt, carries the value through the existing sessionEventGeneration check, and passes it into ordered event processing. The started-call Map and cards are not mutated at receipt. The existing first-start Map uses the passed timestamp, falling back to current time for direct calls. Only the stock edit confirmed clock consumes it; legacy clocks, snapshots, custom renderers and settlement remain unchanged. No remote, pre-attach, durable, wire or background-shell timing expansion.
Validation: the new rendered regression drives the actual subscribeToAgent listener with an argument event awaiting a deferred renderer, receives start after 3000ms and releases loading 1250ms later; it checks 1.3s then 1.8s and settlement. Baseline and receipt-capture removal control each failed only this case (0.0s instead of 1.3s; 18 others passed). Restored production behavior; all 19 interactive-mode-streaming.test.ts tests passed directly with shuffle seeds 33 and 2033. The first npm run check found test variable initialization errors, corrected before final npm run check passed including check:test-policy. Logs /tmp/papi-33-subscription-463c41d3. No live-provider/manual TUI proof claimed.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Added elapsed time to stock edit cards while preserving custom SDK layouts, snapshots, settlement and unrelated clocks. Execution-start receipt time now survives both the subscription queue and renderer loading without out-of-order card mutations. A real-listener rendered regression reproduced the missing queue interval and fails when receipt capture is removed. All 19 focused tests passed with two shuffle seeds, and final repository checks passed. The reviewed candidate was integrated into main at 45b05114a9eb97eabb02bd0153cda91aff201490; no runtime activation or release was performed.
<!-- SECTION:FINAL_SUMMARY:END -->
