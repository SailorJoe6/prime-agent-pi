---
id: PAPI-54
title: Select supported thinking levels for Gemini models
status: In Progress
assignee: []
created_date: '2026-11-22T22:19:00Z'
updated_date: '2026-12-07T00:58:00Z'
labels: []
milestone: m-2
dependencies: []
references:
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/0a0b4c6de01742d598e49e87774424c8e313a148
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/6cd28f90e2391441850485c94b3ff099f579ef7a/packages/ai/src/providers/google-shared.ts
documentation:
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/dfba53a40c277c8341930024b014ffbdaf7e1e68/docs/upstream-feature-inventory.md#adapter-and-mcp-findings
type: feature
ordinal: 54000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Use model-family level metadata on Google and Vertex while preserving budget controls for legacy models. No change to provider selection.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A captured request for a newer fixture alias uses its supported level rather than an unconditional budget.
- [ ] #2 Unsupported off selects the lowest supported level. A legacy budget model keeps its valid budget request.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Trace reasoning selection in `streamSimpleGoogle` and `streamSimpleGoogleVertex` through SDK serialization. Compare the linked upstream change with the current duplicated family checks. Use one shared family-capability mapping for both adapters so known newer aliases get the levels their family supports. Keep the existing provider/model selection, authentication, and public stream options unchanged.
2. For a level-based family, map requested effort to a supported `thinkingLevel` and omit `thinkingBudget`. When off is unsupported, send the lowest supported level without requesting thought output. Keep established legacy budget defaults and overrides, including valid zero-budget behavior where supported; do not emit both request fields.
3. Capture offline outbound request JSON through both adapters. Cover a newer fixture alias with an enabled level and explicit off, asserting the exact supported and lowest values and absence of a budget. Use a legacy budget fixture on both adapters to verify the expected budget and absence of a level. Prove the alias regression fails without the fix, run the affected AI tests and required repository checks, and add the AI changelog fragment for the user-visible correction.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Execution trace: upstream 0a0b4c6de01742d598e49e87774424c8e313a148 routes Gemini 2.x/earlier through budgets and newer generations/latest aliases through levels, then resolves level values from thinkingLevelMap. Current adapters duplicate Gemini-3-only classification and miss Gemini 4/latest aliases. Implement shared generation routing plus metadata resolution; retain public options and legacy budgets. Offline SDK-serialized request captures will cover both adapters.

Implemented shared generation routing, case-insensitive thinkingLevelMap resolution and minimum-level off fallback for Google and Vertex. Offline SDK request matrix: 29 tests pass; focused Google suites: 62 tests pass across google-vertex-gemma4-thinking, google-shared-convert-tools and google-vertex-api-key-resolution. Final regression proof temporarily restored all three original provider files: 16/29 cases failed with the expected dynamic/zero budgets or wrong MINIMAL; candidate restored, shuffle seeds 54 and 540 each pass 29/29. Existing auth suite logs incomplete SDK-mock FinishReason errors but its 8 client-construction assertions pass; no live-provider behavior is claimed. Full npm run check passed once; final recheck in progress after test expansion. Dependencies reused via temporary node_modules link only after verifying byte-identical lockfiles; no dependency changes.
<!-- SECTION:NOTES:END -->
