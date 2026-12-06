---
id: PAPI-69
title: Carry outstanding work through split-turn prefix summaries
status: Ready for Merge
assignee: []
created_date: '2026-12-06T08:34:00Z'
updated_date: '2026-12-06T09:00:00Z'
labels: []
dependencies:
  - PAPI-16
references:
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/8aac8692456c00c01d4e53e60e6d3347a3506559/crates/pa-core/src/session_engine/compaction.rs#L459-L461
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/cef03ad2a17e6138f7373bd0aa0f7b7868e2d5ce/packages/coding-agent/src/core/compaction/compaction.ts#L768-L781
documentation:
  - packages/coding-agent/docs/compaction.md
modified_files:
  - packages/coding-agent/src/core/compaction/compaction.ts
  - packages/coding-agent/test/compaction.test.ts
  - packages/coding-agent/docs/compaction.md
  - packages/coding-agent/.changes/papi-69-split-turn-outstanding-work.md
type: bug
ordinal: 69000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Released upstream v0.10.1 asks the dedicated split-turn prefix summary to capture work started in the discarded prefix that is still in flight. Pi asks for Outstanding Work in the history summary, but the separate prefix request omits it and may run without a history request. Close only that gap. Keep PAPI-16 Done and preserve history/update/branch prompts, request routing, token budgeting, and persistence.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The actual split-turn prefix summary request asks for still-running subagents, background bash work, heartbeats, and the active goal started in the discarded prefix, or explicitly `(none)` when nothing qualifies.
- [x] #2 A deterministic provider-free captured-request regression reaches the default production split-turn path with no history-summary request and distinguishes the missing prompt section from the corrected request.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Add an `Outstanding Work` section to `TURN_PREFIX_SUMMARIZATION_PROMPT` in `packages/coding-agent/src/core/compaction/compaction.ts`, matching released upstream v0.10.1: ask for still-running subagents, background bash work, active heartbeats and the active goal only if started in the discarded prefix and still in flight. Ask for explicit `(none)` if nothing qualifies. Leave the other prefix sections, history/update/branch prompts, routing, completion budgets, token estimator logic, and persistence unchanged. Keep the shared prefix builder so the estimator sees the same added text as the request.

2. Add a PAPI-69 regression to `packages/coding-agent/test/compaction.test.ts`. Use deterministic first-turn entries that cut inside the turn, with identifiable discarded-prefix and retained-suffix content. Use real `prepareCompaction` and `compact` with the default summary call runner; mock only the provider completion boundary using the suite’s existing fixture. Prove the cut yields a nonempty prefix and no history messages, then assert exactly one captured request containing the prefix but not the retained suffix. In its instruction section, verify `Outstanding Work`, all four categories, the prefix and still-in-flight limits, and explicit `(none)` guidance. Do not substitute a direct prompt-builder call or count canned summary output as proof.

3. Show the regression fails at the missing instruction on unchanged production text and passes with the section present. Run the focused compaction suite from `packages/coding-agent` and the repository’s `npm run check` and `npm run check:test-policy`. Add the normal coding-agent changelog fragment; record the exact offline evidence in PAPI-69 without claiming live model behavior, full parity, or changing PAPI-16.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Provider-free regression: from packages/coding-agent, `npx tsx ../../node_modules/vitest/dist/cli.js --run test/compaction.test.ts -t PAPI-69` failed on the unchanged prefix prompt at the missing Outstanding Work heading after proving one prefix-only request; the full compaction test file then passed (45 tests) with the prompt fixed. This validates the sent request, not live model behavior.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Split-turn prefix requests now ask for in-flight work started in the discarded prefix, even without a history request. History/update/branch prompts, routing, budget logic, and persistence are unchanged. The regression captures the default production request without using a live provider.
<!-- SECTION:FINAL_SUMMARY:END -->
