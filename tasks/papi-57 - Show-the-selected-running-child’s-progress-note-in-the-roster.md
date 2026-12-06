---
id: PAPI-57
title: Show the selected running child’s progress note in the roster
status: Ready for Merge
assignee: []
created_date: '2026-11-22T23:25:00Z'
updated_date: '2026-12-06T07:17:00Z'
labels: []
milestone: m-1
dependencies: []
references:
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/a8834c5b44311a9fd2b1a748d12fcbe042ce8c3e/crates/pa-tui/src/agents_view/render.rs#L614-L649
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/6cd28f90e2391441850485c94b3ff099f579ef7a/packages/coding-agent/src/modes/agents-view/agents-view-mode.ts#L2799-L2817
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/6cd28f90e2391441850485c94b3ff099f579ef7a/packages/coding-agent/src/core/agent-session.ts#L11402-L11415
documentation:
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/977e7a68c68068e159efa2d8a8e77b25841c8aed/docs/upstream-feature-inventory.md#commands-installation-and-terminal-controls
  - docs/agents-roster.md
modified_files:
  - docs/agents-roster.md
  - packages/coding-agent/.changes/papi-57-child-roster-progress.md
  - packages/coding-agent/docs/daemon.md
  - packages/coding-agent/src/cli/daemon-launch.ts
  - packages/coding-agent/src/modes/agents-view/agents-view-mode.ts
  - packages/coding-agent/src/modes/agents-view/roster-store.ts
  - packages/coding-agent/src/modes/daemon/active-session-state.ts
  - packages/coding-agent/src/modes/daemon/agent-roster.ts
  - packages/coding-agent/src/modes/daemon/daemon-mode.ts
  - packages/coding-agent/src/modes/daemon/daemon-protocol.ts
  - packages/coding-agent/src/modes/daemon/daemon-session-list.ts
  - packages/coding-agent/test/agents-view-mode.test.ts
  - packages/coding-agent/test/agents-view-roster.test.ts
  - packages/coding-agent/test/daemon-agent-roster.test.ts
type: feature
ordinal: 57000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Use the existing accepted progress note from the child snapshot (v0.10.1). This is selected-row display, not a new Python API, history, or Activity column replacement.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Two running fixture children have different notes. Moving selection shows only the selected child’s latest accepted note, wrapped under its row.
- [x] #2 A blank note or a child that is no longer running shows no stale note. Selecting another row does not change either child’s work.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Trace the latest accepted `progressNote` from `AgentSession`’s RLM child snapshot to the `/agents` row model. Reuse the existing snapshot update path and running-child state; retain the note as optional view data, not a new Python API, persistence, or history. Leave the Activity column and child controls unchanged.
2. In `AgentsViewMode.renderSessionRows`, show the selected running child’s nonblank note directly beneath its row. Use existing terminal-width-aware wrapping and keep the selected row visible within the roster viewport. Recompute from current selection and snapshot so blank/missing notes, stopped children, and selection changes remove prior text. Note lines are not selectable and navigation does not mutate child work.
3. Extend `packages/coding-agent/test/agents-view-mode.test.ts` using real roster render/input paths and deterministic snapshots: switch between two running children with different notes at narrow width, replace a note, clear blank/non-running states, and assert navigation sends no child work/control changes. Prove the regression fails when display behavior is disabled; run the modified suite and repository checks (`npm run check`, `npm run check:test-policy`). Add the coding-agent changelog fragment.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Execute trace: accepted progress already arrives in `rlm_child_update`, but the bound child row does not get a roster update on a note-only change. Extend the existing roster push with capability-gated optional note metadata; no new command or Python API. The `/agents` regression failed before the renderer change at the assertion that the note appears directly below alpha.

Candidate evidence: 167 tests passed across agents-view-mode, agents-view-roster, daemon-agent-roster and daemon-launch via npx tsx ../../node_modules/vitest/dist/cli.js --run from packages/coding-agent. Four focused renderer/transport/socket tests passed with shuffle seeds 57 and 1057. Targeted regression proofs failed with renderer absent, bound-child invalidation disabled, and roster capability filtering bypassed. npm run check, npm run check:test-policy and git diff --check passed. An earlier unrelated ledger unreadable failure in the existing saved-session deletion test reproduced at pristine base 26c54ff4c; the final four-suite run passed.

Accepted review revision: bound children use their own accepted progress-note events, including live follow-ups after original run status is done. Turn boundaries, blank notes and inactive state suppress stale notes. Only actual child rows (including scoped agent rows) show notes; selectable summary expanders never do. Both provider-free regressions failed on df9195b7 at the expected assertions (missing fresh follow-up note and leaked scoped-child note). After the fix: 180 tests passed across agents-view-mode, agents-view-roster, daemon-agent-roster, daemon-launch and rlm-progress-notes; focused PAPI-57 tests passed with shuffle seeds 57 and 1057; npm run check, npm run check:test-policy and git diff --check passed.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
In /agents, the selected running child shows its latest accepted wrapped progress note, including fresh notes during retained follow-up work. Blank or idle notes and notes on summary rows are hidden. Navigation sends no input, Activity and history are unchanged, and older daemons retain the ordinary roster.
<!-- SECTION:FINAL_SUMMARY:END -->
