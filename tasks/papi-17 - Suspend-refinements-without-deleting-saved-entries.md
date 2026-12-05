---
id: PAPI-17
title: Suspend refinements without deleting saved entries
status: In Progress
assignee: []
created_date: '2026-11-22T22:18:00Z'
updated_date: '2026-12-05T20:50:00Z'
labels: []
milestone: m-1
dependencies: []
references:
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/f0c2d328ab7884512dc098f8068fa51568360096
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/6cd28f90e2391441850485c94b3ff099f579ef7a/packages/coding-agent/src/core/agent-session.ts
documentation:
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/dfba53a40c277c8341930024b014ffbdaf7e1e68/docs/upstream-feature-inventory.md#python-shell-and-durable-session-control
type: feature
ordinal: 17000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Provide a master setting for harness refinement generation, application and injected context. Preserve existing automatic scheduling preferences.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 With refinements off, neither manual nor automatic requests apply edits and saved entries remain intact.
- [ ] #2 Fresh sessions omit refinement context while off. Re-enabling restores access to the same entries.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Add the enabled-by-default, global-only **Harness refinements** switch to Pi’s settings and `/settings`. Use the same live policy in the session that owns refinement; workspace settings must not override it. Leave `autoRefine` enabled/interval/cooldown/compaction preferences untouched.
2. Gate manual admission (including Python `refine.run()` and manual CLI/RPC routes) and automatic review/planning in `AgentSession`. Recheck at the shared `_applyRefine` boundary before mutating or saving state so a plan already in flight cannot write while disabled. Refuse manual requests clearly; drop disabled work without recording a successful edit. Keep saved entries and history intact.
3. While off, suppress digest construction/injection and exclude typed refinement notices/digests (including embedded compaction digest fields) when projecting context for model requests. Check the SDK request conversion and the compaction/branch summary builders, without rewriting transcripts or removing ordinary messages. On re-enable use the same saved entries and normal digest freshness rules. No promise to erase prior prose or recall requests already sent. Keep unrelated factory and scheduling changes out of this ticket.
4. Use isolated settings/state and captured faux-provider requests to prove the toggle persists globally, disabled manual/automatic work does not generate or apply changes (including a plan released after switching off), and a fresh disabled session omits a seeded entry that appears again after re-enabling. Assert unchanged saved entries and scheduling preferences. Cover retained typed context where it can reach requests. Update settings docs and a changelog fragment; run the affected suites and project checks.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Execution slice: implement the global Harness refinements switch end to end, with live admission/application gates and typed-context projection. Settings/UI and projection changes are delegated in this same Episode worktree; all code will be reviewed and committed as one slice. Saved state/history and autoRefine scheduling preferences remain unchanged. Validation uses isolated settings/state and faux-provider requests; no runtime activation or merge.
<!-- SECTION:NOTES:END -->
