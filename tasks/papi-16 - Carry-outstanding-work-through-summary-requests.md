---
id: PAPI-16
title: Carry outstanding work through summary requests
status: Ready for Merge
assignee: []
created_date: '2026-11-22T22:18:00Z'
updated_date: '2026-12-05T20:28:00Z'
labels: []
milestone: m-1
dependencies: []
references:
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/00ec2549e2d1507e6ad4e803936ee87ca2bf450b
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/6cd28f90e2391441850485c94b3ff099f579ef7a/packages/coding-agent/src/core/compaction/compaction.ts
documentation:
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/dfba53a40c277c8341930024b014ffbdaf7e1e68/docs/upstream-feature-inventory.md#python-shell-and-durable-session-control
  - packages/coding-agent/docs/compaction.md
modified_files:
  - packages/coding-agent/src/core/compaction/compaction.ts
  - packages/coding-agent/src/core/compaction/branch-summarization.ts
  - packages/coding-agent/docs/compaction.md
  - packages/coding-agent/.changes/papi-16-outstanding-summary-work.md
  - packages/coding-agent/test/suite/agent-session-compaction.test.ts
  - >-
    packages/coding-agent/test/suite/agent-session-branch-summary-auxiliary-model.test.ts
type: feature
ordinal: 16000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Include recoverable work in initial, update and branch summary prompts. Preserve existing sections and hooks; the request does not guarantee model compliance or authorize restarting work.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A captured initial request asks for an in-flight child and its recovery pointer alongside ordinary progress.
- [x] #2 Update and branch requests ask for pending jobs, delivery paths and active goal or heartbeat pointers.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Adapt released upstream `00ec2549e2d1507e6ad4e803936ee87ca2bf450b` at the existing Pi request seams: `buildSummarizationPrompt` for initial and update compaction, and the default template in `branch-summarization.ts` for tree-navigation summaries. Add a short Outstanding Work section alongside ordinary progress. Keep the existing sections, compaction and tree hooks, custom focus and branch replacement behavior, and request budgeting paths.
2. Ask for known in-flight child name/task/status and `rlm.list_subagents()` as its recovery pointer. Ask for pending jobs and their existing result or notification delivery paths, plus the active goal or heartbeat and the supported lookup pointers (`goal.get()` and `rlm_heartbeat.list()`). Use Pi's actual delivery terminology; do not imply that a lost handle can be awaited. For an update, retain still-pending items from the previous summary and update or remove them when newer evidence changes their status. Report no outstanding work when none is known. This is summary guidance only: no live inventory collection, restart, replay, result delivery, or promise of model compliance.
3. Capture actual initial, update (with a prior summary), and default branch requests using the existing faux-provider session suites. Use transcript fixtures with ordinary progress and pending work; assert what each request asks the model to retain, including update and branch job/delivery and goal/heartbeat pointers. Check that existing sections and supported custom-instruction/hook behavior remain intact. Prove the new request assertions fail before the change and pass after it. Run the modified suites and `npm run check`; add a short coding-agent changelog fragment describing the summary guidance, not guaranteed recovery.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
PAPI-16 execution slice: verified exact independent task evidence at 7dc3367f43584e62a7e4ddc869495fd6ca0c38b0 and Episode base 95c65095b0773da9c225317c88773e2f51f0a0a1. Inspected upstream 00ec2549e2d1507e6ad4e803936ee87ca2bf450b and Pi request seams. Adding prompt-only Outstanding Work guidance for initial/update/default branch summaries; faux-provider request tests will prove baseline failure before production edits. No live inventory, lifecycle changes, runtime activation, or recovery execution.

Implemented initial/update compaction and default branch request guidance in the existing templates. Existing section text, kernel note, request budgeting, custom focus, branch replacement and hook execution remain unchanged. Faux-provider regressions capture actual session requests, separate transcript fixtures from requested guidance, and include ordinary progress plus pending child/job/goal/heartbeat context. Baseline: 3 expected missing-section failures, 61 pass (/tmp/papi16-tests-baseline.log). After change: 64/64 pass; final realistic-fixture run also 64/64 (/tmp/papi16-tests-postchange-fixtures.log). Command from packages/coding-agent: npx tsx ../../node_modules/vitest/dist/cli.js --run test/suite/agent-session-compaction.test.ts test/suite/agent-session-branch-summary-auxiliary-model.test.ts. npm run check passed, including test-policy, types, installer, push-guard and browser-smoke (/tmp/papi16-check.log); final-file rerun is being retained separately. Added docs/compaction.md guidance and coding-agent changelog fragment. Prompt-only behavior; no runtime inventory/restart/result delivery guarantee. Split-turn prefix template is unchanged; selected task covers initial/update history and default branch requests.

Published code candidate 09d575e64f1c3b237aaf69204ba5bda285d86a7b to refs/heads/JLanders/prime-agent-papi-16-episode-7fc73302; git ls-remote confirms the exact head. Final-file npm run check passed (/tmp/papi16-check-final.log) and all pre-commit checks passed again (/tmp/papi16-commit.log). Code and nested task workspaces are clean. Both modified suites passed 64/64 with realistic pending-work fixtures. Candidate ready for owning Conversation review; no merge, lifecycle status change, activation or cleanup performed.

Milestone m-1 parity evidence: PAPI-16 acceptance covers initial/update history and default branch summary requests only. In upstream 00ec2549e2d1507e6ad4e803936ee87ca2bf450b the separate split-turn prefix request also asks about outstanding work. Pi leaves that prefix unchanged; a long first turn may send only that request. Full upstream parity is not demonstrated; assess the remaining prefix gap against the m-1 inventory before milestone closure.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Added Outstanding Work guidance to initial, update and default branch summary requests: known child identity/status and lookup, pending job delivery context, active goal/heartbeat lookup, none-known guidance, and still-pending carry-forward on updates. Captured actual faux-provider requests; verified custom focus, replacement and compaction hook behavior. Both acceptance criteria demonstrated by passing request-capture tests; code candidate awaits Conversation review. Status remains In Progress.
<!-- SECTION:FINAL_SUMMARY:END -->
