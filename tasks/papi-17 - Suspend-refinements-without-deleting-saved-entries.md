---
id: PAPI-17
title: Suspend refinements without deleting saved entries
status: Ready for Merge
assignee: []
created_date: '2026-11-22T22:18:00Z'
updated_date: '2026-12-05T21:17:00Z'
labels: []
milestone: m-1
dependencies: []
references:
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/f0c2d328ab7884512dc098f8068fa51568360096
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/6cd28f90e2391441850485c94b3ff099f579ef7a/packages/coding-agent/src/core/agent-session.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/commit/2b9fc1505b63869de9a3163560a2a62b29a7b259
documentation:
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/dfba53a40c277c8341930024b014ffbdaf7e1e68/docs/upstream-feature-inventory.md#python-shell-and-durable-session-control
  - packages/coding-agent/docs/settings.md
modified_files:
  - packages/coding-agent/docs/settings.md
  - packages/coding-agent/src/core/agent-session.ts
  - packages/coding-agent/src/core/compaction/branch-summarization.ts
  - packages/coding-agent/src/core/compaction/compaction.ts
  - packages/coding-agent/src/core/messages.ts
  - packages/coding-agent/src/core/settings-manager.ts
  - packages/coding-agent/src/modes/interactive/components/settings-selector.ts
  - packages/coding-agent/src/modes/interactive/interactive-mode.ts
  - packages/coding-agent/test/compaction.test.ts
  - packages/coding-agent/test/session-command-messages.test.ts
  - packages/coding-agent/test/settings-manager.test.ts
  - >-
    packages/coding-agent/test/suite/agent-session-refine-auxiliary-model.test.ts
  - packages/coding-agent/.changes/papi-17-suspend-refinements.md
type: feature
ordinal: 17000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Provide a master setting for harness refinement generation, application and injected context. Preserve existing automatic scheduling preferences.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 With refinements off, neither manual nor automatic requests apply edits and saved entries remain intact.
- [x] #2 Fresh sessions omit refinement context while off. Re-enabling restores access to the same entries.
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

Implemented one end-to-end slice. Global-only harnessRefinements defaults on; /settings changes the owning live SettingsManager. Manual /refine/RPC and refine.run admission, automatic review/planning, and the shared apply boundary enforce the switch. Saved entries/history and autoRefine preferences are not deleted or reset. Model projection filters typed digests/notices and embedded compaction digests without rewriting transcripts or ordinary prose. Normal/split compaction and branch summaries share that policy. Re-enabling restores retained context; disabled compaction re-arms lazy digest delivery for the next enabled turn.

Validation (from packages/coding-agent): npx tsx ../../node_modules/vitest/dist/cli.js --run test/settings-manager.test.ts test/session-command-messages.test.ts test/compaction.test.ts test/suite/agent-session-refine-auxiliary-model.test.ts test/suite/agent-session-serialized-refine.test.ts test/suite/agent-session-compaction.test.ts test/suite/agent-session-branch-summary-auxiliary-model.test.ts — 225/225 pass. Repeated the same command with --sequence.shuffle --sequence.seed=17 and seed=71: 225/225 pass each. Root npm run check passes in full, including test-policy, TypeScript, installer, 31 push-guard cases, and browser smoke. git diff --check passes.

Mutation proof: merged rather than global-only settings failed all 9 setting cases; bypassed typed-context filter failed all 4 projection/summary cases; removed admission/apply guard failed both manual/in-flight cases; removed automatic gates failed both interactive/serialized automatic cases; bypassed AgentSession converter filtering failed retained-context regression; removed disabled-compaction re-arm failed restore regression. All production behavior restored before final full validation. The first strengthened in-flight fixture run failed due to a duplicate create ID; corrected fixture to update the seeded entry, then reran normal and both shuffle seeds without retries. Initial worker attempts before npm ci could not load the runner; no assertions ran. npm ci completed without lockfile changes and reported existing audit vulnerabilities; dependency/security changes remain outside scope.

Independent read-only review identified the disabled-compaction restore gap, now fixed and mutation-proven; no additional concrete blockers. No new daemon wire commands/events. No runtime activation, release, merge, lifecycle status change, or resource cleanup. Candidate is ready for owning Conversation review; status remains In Progress.

Accepted attached-daemon settings finding repaired in code 2b9fc1505b63869de9a3163560a2a62b29a7b259, published non-force on the existing Episode branch. The prior 225-test candidate evidence above is historical, not proof of this repair. getHarnessRefinementsEnabled now reads persisted global storage at each existing gate; an explicit latest-write token preserves immediate local queued setter behavior. Storage errors retain the last readable preference. No wire change or broad settings reload.

Repair validation uses distinct real file-backed UI and pre-existing worker SettingsManagers sharing isolated global storage, with persisted/flush-completed UI toggles. Supported session APIs and the faux provider cover manual/host admission, interactive/serialized automatic suppression and reenable/application, late-apply rejection, context omission/restoration from unchanged saved entries, retained typed context and disabled-compaction restoration, and unchanged autoRefine. rlmDepth:0 explicitly prevents inherited child depth from skipping automatic gates. A narrowly restored factory interception supplies the real worker manager at suite-harness construction; no live daemon activation/UAT is claimed.

Mutation proof: restoring the cached getter caused 11 failures across 108 tests (9 session cases, including two expected reenable completion timeouts, and 2 settings cases). Removing the pending-local override failed the queued-switch regression. All mutations restored before final validation. The first full repair run had all 230 assertions pass but exited 1 due to a theme highlighter import completing after test teardown; fixed test setup to await the existing highlighter/validator preload promises. No production theme change or retry-to-green.

Final repair validation from packages/coding-agent: npx tsx ../../node_modules/vitest/dist/cli.js --run test/settings-manager.test.ts test/session-command-messages.test.ts test/compaction.test.ts test/suite/agent-session-refine-auxiliary-model.test.ts test/suite/agent-session-serialized-refine.test.ts test/suite/agent-session-compaction.test.ts test/suite/agent-session-branch-summary-auxiliary-model.test.ts: 230/230, exit 0. Same command with --sequence.shuffle --sequence.seed=17 and seed=71: 230/230, exit 0 each. Root npm run check and actual commit hooks passed without final fixes, including test policy, TypeScript, installer, 31 push-guard cases, and browser smoke. git diff --check passed. Independent read-only review found no further concrete defects; Episode inspected the exact diff. Settings documentation and changelog updated.

Evidence-only publication authorized separately after code publication. Owner comment preserved. Status remains In Progress, pending owner review; no merge, activation, restart, release, lifecycle, or cleanup writes.
<!-- SECTION:NOTES:END -->

## Comments

<!-- COMMENTS:BEGIN -->
author: pi-upstream-parity
created: 2026-12-05T21:02:00Z

---

Owner review of ae89e79afa6bf30c37adcfdcea938c0a972c385f: not ready to merge. In an attached daemon chat, `/settings` saves the switch through the separate UI SettingsManager, but the existing worker continues to read its cached global value. Astra reproduced the stale read with two real managers; owner verified the UI/worker wiring. This leaves refinement generation, late apply and context projection enabled after the UI says off. Revise in the existing Episode: make the active worker honor the persisted global switch at the current gates. Prove off/on across distinct UI and worker settings lifecycles, including no late apply while off, omitted context, and restoration from the same entries. Preserve saved entries and scheduling settings; no wire change prescribed. Existing candidate test evidence remains historical; no status change.

---
<!-- COMMENTS:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Added the global Harness refinements switch and repaired existing attached-daemon workers to honor persisted off/on at generation, application, and context gates without restart. Saved entries/history and autoRefine preferences remain intact. Repair code: 2b9fc1505b63869de9a3163560a2a62b29a7b259. Distinct real UI/worker manager tests and mutation proof cover the accepted stale-settings finding. All 230 focused tests pass normally and with shuffle seeds 17/71; full repository checks and commit hooks pass. Awaiting owner review; no merge, activation, or live daemon UAT claimed.
<!-- SECTION:FINAL_SUMMARY:END -->
