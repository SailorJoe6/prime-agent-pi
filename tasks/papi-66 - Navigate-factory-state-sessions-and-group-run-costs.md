---
id: PAPI-66
title: Navigate factory state sessions and group run costs
status: In Planning
assignee: []
created_date: '2026-11-26T20:37:00Z'
updated_date: '2026-12-09T08:33:00Z'
labels: []
milestone: m-3
dependencies:
  - PAPI-14
references:
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/033eea1705c5ae953fe7cd7a5e7e7c45317e0dfe/CHANGELOG.md#L62-L66
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/033eea1705c5ae953fe7cd7a5e7e7c45317e0dfe/CHANGELOG.md#L72-L77
documentation:
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/dfba53a40c277c8341930024b014ffbdaf7e1e68/docs/upstream-feature-inventory.md#factory-workflows-sessions-and-terminal-controls
type: feature
ordinal: 66000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Track the v0.10.3 factory terminal and context changes on top of the original run controls; do not add a new billing engine.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Open the selected state session and return to the same run/state. Navigation does not stop work; confirmed stop and resume affect only the selected eligible run or state.
- [ ] #2 Grouped factory-run cost retains deleted-child spend, and the Agents view and activity dock distinguish stored specs from live runs.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Use the released v0.10.3 behavior (`407aa2b2d`, `ec3feb6e3`, `30ce0e55c`) on top of PAPI-14 and the current Pi factory runtime.

1. In the Factory page, navigate run headers and states that actually spawned a session. Enter/right opens the latest session for the selected state through the existing session navigation path. Return to the same run/state by stable identity, with a safe fallback if it disappears. Navigation and refresh must never stop work. Confirm stop against the exact selected run or running state session, and recheck eligibility before dispatch; keep resume scoped to the selected paused run. Reuse configurable bindings and existing session and factory controls.
2. Carry stable run/spec attribution through the existing child/session and RLM ledger paths into `/context`. Group by run identity, not display name; sum existing token and cost values once, retaining attributable deleted-child usage without restoring deleted sessions or double counting retained cost. Leave ordinary child accounting intact; reconcile the family cost with Agents view. No new billing engine.
3. Use the existing session-scoped factory activity surfaces to show stored factory definitions separately from live runs in Agents view and the expanded activity dock. Count the stored definitions independently of the current graph window. Preserve opt-in behavior and normal startup/attach when data is absent; if a wire addition is needed, use the existing optional compatibility path. No cross-session inventory or cache expansion (PAPI-148/PAPI-172).
4. Add offline regressions for exact open/return under refresh, no implicit stop, confirmation and stale/ineligible controls with a second run as a control, grouping across two runs of the same spec and deleted-child spend without double counting, and spec-only/live/finished counts. Run each modified test file in its native environment, seeded repeats for ordering-sensitive tests, and `npm run check`. Document the visible controls, counts and cost behavior and add the coding-agent changelog fragment.
<!-- SECTION:PLAN:END -->
