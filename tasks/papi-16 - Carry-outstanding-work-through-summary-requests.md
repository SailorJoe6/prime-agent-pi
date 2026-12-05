---
id: PAPI-16
title: Carry outstanding work through summary requests
status: In Progress
assignee: []
created_date: '2026-11-22T22:18:00Z'
updated_date: '2026-12-05T20:19:00Z'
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
type: feature
ordinal: 16000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Include recoverable work in initial, update and branch summary prompts. Preserve existing sections and hooks; the request does not guarantee model compliance or authorize restarting work.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A captured initial request asks for an in-flight child and its recovery pointer alongside ordinary progress.
- [ ] #2 Update and branch requests ask for pending jobs, delivery paths and active goal or heartbeat pointers.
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
<!-- SECTION:NOTES:END -->
