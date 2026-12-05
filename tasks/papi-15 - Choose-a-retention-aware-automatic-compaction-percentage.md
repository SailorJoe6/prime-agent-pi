---
id: PAPI-15
title: Choose a retention-aware automatic compaction percentage
status: In Progress
assignee: []
created_date: '2026-11-22T22:18:00Z'
updated_date: '2026-12-05T18:58:00Z'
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
type: feature
ordinal: 15000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Expose the trigger percentage in settings while retaining reserve and keep settings, existing output headroom and hooks.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Changing a valid percentage moves the trigger for a fixed model window.
- [ ] #2 Low percentages floor at retained history plus summary reserve without repeatedly compacting the same history; high settings respect available headroom.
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
<!-- SECTION:NOTES:END -->
