---
id: PAPI-15
title: Choose a retention-aware automatic compaction percentage
status: In Progress
assignee: []
created_date: '2026-11-22T22:18:00Z'
updated_date: '2026-12-05T19:07:00Z'
labels: []
milestone: m-1
dependencies: []
references:
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/a498cbd49321f932e2c8bfe62a8777277f94f489
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/6cd28f90e2391441850485c94b3ff099f579ef7a/packages/coding-agent/src/core/compaction/compaction.ts
documentation:
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/dfba53a40c277c8341930024b014ffbdaf7e1e68/docs/upstream-feature-inventory.md#python-shell-and-durable-session-control
  - packages/coding-agent/docs/compaction.md
  - packages/coding-agent/docs/settings.md
modified_files:
  - packages/coding-agent/docs/compaction.md
  - packages/coding-agent/docs/settings.md
  - packages/coding-agent/src/core/compaction/compaction.ts
  - packages/coding-agent/src/core/settings-manager.ts
  - packages/coding-agent/test/compaction.test.ts
  - packages/coding-agent/test/settings-manager.test.ts
  - packages/coding-agent/test/suite/agent-session-compaction.test.ts
  - packages/coding-agent/.changes/papi-15-compaction-percentage.md
type: feature
ordinal: 15000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Expose the trigger percentage in settings while retaining reserve and keep settings, existing output headroom and hooks.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Changing a valid percentage moves the trigger for a fixed model window.
- [x] #2 Low percentages floor at retained history plus summary reserve without repeatedly compacting the same history; high settings respect available headroom.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Add `compaction.thresholdPercent` to Pi’s existing settings resolution. Match released upstream `a498cbd49`: finite numbers from 1 through 100 (fractions allowed), default 95, invalid input treated as unset. Preserve project/global precedence and independent `enabled`, `keepRecentTokens` and `reserveTokens`. Use existing settings surfaces, not a new daemon command or settings subsystem. Document configuration and effective bounds in the compaction/settings docs and add the user-facing changelog fragment.
2. Centralize the automatic threshold in `core/compaction/compaction.ts` and use it from both threshold checks in `core/agent-session.ts`. Raise the requested percentage to a floor that fits retained history and both summary budgets (upstream uses `keepRecentTokens + 2 * reserveTokens + 1`), then cap it at the safe ceiling. Preserve Pi’s existing reserve/output headroom semantics; when limits conflict, headroom wins. Keep post-compaction stale-usage and no-progress safeguards so unchanged retained history does not cause repeated summaries. Leave manual, overflow and model-requested compaction, summary budgets/content, hooks and continuation ordering unchanged. PAPI-16 is separate.
3. Extend existing settings and compaction tests. Show that two valid percentages change the trigger with the same model window and history, that a low request floors without re-summarizing unchanged history, and that a high request (or a floor above the ceiling) cannot override headroom. Cover defaults, invalid/fractional values, precedence and disabled auto-compaction. Use existing faux-provider session coverage to prove the setting reaches automatic decisions and that hooks and manual/overflow behavior remain intact. Run the affected focused suites, red controls for the added behavior, and `npm run check`.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Implemented the percentage threshold in the existing shared shouldCompact path (both AgentSession callers already use it), plus settings resolution, documentation and focused regression cases. No daemon wire changes. Validation in progress. This fresh Episode required npm ci; install completed without lockfile changes. npm reported 30 dependency vulnerabilities (10 moderate, 16 high, 4 critical); no dependency upgrade or audit fix is included in this task.

Validation: npm run check passed (Biome, required check:test-policy, TypeScript, installer, 31 push-guard cases, browser-smoke). Focused compaction.test.ts: 41/41; settings-manager.test.ts: 82/82; suite/agent-session-compaction.test.ts: 50/50, also 50/50 with --sequence.shuffle --sequence.seed=15 and =95. Run focused files from packages/coding-agent with npx tsx ../../node_modules/vitest/dist/cli.js --run <file>.
Red controls: reverting shouldCompact to the prior reserve-only comparison failed 10 new unit cases; bypassing settings validation/scope fallback failed 13 settings cases; returning the raw requested threshold without bounds failed 2 session and 3 unit cases; forcing resolved percentage95 failed 3 session wiring cases. All temporary mutations restored. Initial session fixture attempts failed because faux computes actual usage rather than preserving supplied Usage counters; corrected fixtures use real sized content. Existing manual, requested, overflow, hooks and goal-continuation regressions remain green. No paid/live-provider calls.
Acceptance: valid percentages move the automatic trigger for fixed windows/history; low requests floor at keepRecentTokens + 2*reserveTokens + 1, with the existing stale-usage/no-progress protections preserved; the contextWindow - reserveTokens ceiling wins over both high percentages and a conflicting floor. Optional field preserves existing extension callers. Both AgentSession sites already call shouldCompact; no session-control or daemon wire change was needed. No runtime activation, merge or lifecycle-status mutation.
<!-- SECTION:NOTES:END -->

## Comments

<!-- COMMENTS:BEGIN -->
author: pi-upstream-parity
created: 2026-12-05T19:07:00Z

---

Owner review of 9cba5fe20f6ab774765d422fc80e2bd9d6de4c32: AC2 is not yet accepted. Astra reproduced repeat summaries via AgentSession.prompt with fresh faux responses and the built-in summarizer (20k window, 1%, keep 5k, reserve 1k): counts 0/1/2/3, redundant summaries at the same retained boundary with empty new slices. Pre-stamped responses in the original test masked the issue. Revise the same Episode within automatic-threshold scope so unchanged history is not summarized again while real progress can still compact. Preserve manual/requested/overflow paths and hooks. Use fresh response factories and prove red/green through the public path, including no repeat summary provider call. Coordinate a separate window before any Episode task-store write.

---
<!-- COMMENTS:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Added compaction.thresholdPercent (finite 1–100, fractions supported, default95), valid-scope precedence and retention/headroom-bounded automatic triggering. Updated settings/compaction docs and changelog. All three focused suites, seeded session runs, red controls and npm run check completed; candidate awaits owning Conversation review. Status remains In Progress.
<!-- SECTION:FINAL_SUMMARY:END -->
