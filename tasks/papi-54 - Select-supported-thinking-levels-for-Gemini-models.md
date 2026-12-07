---
id: PAPI-54
title: Select supported thinking levels for Gemini models
status: Done
assignee: []
created_date: '2026-11-22T22:19:00Z'
updated_date: '2026-12-07T01:58:00Z'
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
  - docs/google-thinking-levels.md
modified_files:
  - packages/ai/src/providers/google-shared.ts
  - packages/ai/src/providers/google.ts
  - packages/ai/src/providers/google-vertex.ts
  - packages/ai/test/google-vertex-gemma4-thinking.test.ts
  - docs/google-thinking-levels.md
  - packages/ai/.changes/papi-54-google-thinking-levels.md
type: feature
ordinal: 54000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Use model-family level metadata on Google and Vertex while preserving budget controls for legacy models. No change to provider selection.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A captured request for a newer fixture alias uses its supported level rather than an unconditional budget.
- [x] #2 Unsupported off selects the lowest supported level. A legacy budget model keeps its valid budget request.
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

Candidate published at code commit 473fe07094208e3705c2458782b4cc98a80e8271 on JLanders/prime-agent-papi-54-episode-92eef1b8. Final npm run check passed (format/lint, test-policy, typecheck, installer, push guard and browser-smoke). AC1: captured alias medium maps to HIGH on both adapters with no budget. AC2: explicit off selects LOW or mapped MINIMAL without includeThoughts; legacy 2.5 flash sends budget 2048, custom zero, or off zero without a level. No provider selection/authentication/public stream option or daemon wire changes. Documentation: docs/google-thinking-levels.md. No runtime activation, merge or lifecycle status mutation.

Owner review correction at 473fe070: AC2 is not yet met. Realistic gemini-3-flash-preview thinkingLevelMap {off:null} serializes LOW instead of supported MINIMAL for off and explicit minimal on Google and Vertex. Four offline SDK request regressions reproduce the defect (4 failed, 33 passed); explicit mapped LOW overrides remain green. Restore the known Flash family minimum only when the wire value is unmapped, retain explicit mappings and no thought output for off. Prior candidate completion claims are superseded by this finding; no lifecycle change.

Correction complete at code 7d13b9de1830ec9470676809ec3bd9f75511793e: unmapped Gemini 3 Flash off and explicit minimal select MINIMAL on Google and Vertex; explicit mapped LOW still wins. Off JSON omits includeThoughts. Shared family matching retains original Gemini 3.x Flash/Flash-Lite handling; corrected the speculative 3.7 fixture accordingly. Legacy 2.5 default/custom-zero/off budgets, newer aliases, Gemma4 and Pro cases remain covered. Corrected docs/google-thinking-levels.md and AI fragment. Before fix, four realistic gemini-3-flash-preview {off:null} SDK-serialized request cases failed LOW vs MINIMAL (33 others passed); after fix 70/70 focused tests pass. From packages/ai: npx tsx ../../node_modules/vitest/dist/cli.js --run test/google-vertex-gemma4-thinking.test.ts test/google-shared-convert-tools.test.ts test/google-vertex-api-key-resolution.test.ts. Matrix alone passes 37/37 with --sequence.shuffle --sequence.seed=54 and =540. npm run check passed exit 0 (926 files, no format fixes; test policy, typecheck, installer, 31 push-guard cases and browser smoke). Existing mock FinishReason/payload-captured stderr is unchanged; no live provider calls or credentials used. Candidate pushed and direct remote code head verified; no selection/auth/public API, lifecycle, main or runtime action. Prior candidate's AC2 claim is superseded by this corrected evidence.

Owner accepted Request Changes on 7d13b9de1830ec9470676809ec3bd9f75511793e after independent review (sub-caf8d09c). AC2: for Gemini Flash with thinkingLevelMap {off:null,minimal:null}, low is the first supported effort, but google-shared.ts discards it without an explicit wire mapping and sends unsupported MINIMAL on Google and Vertex. Resolve that effort via the enabled-level resolver and capture LOW without thought output on both adapters. Preserve explicit mappings, prior Flash minima and legacy budgets.

Accepted AC2 finding reproduced on 7d13b9de1830ec9470676809ec3bd9f75511793e: added gemini-3-flash-preview off fixtures with thinkingLevelMap {off:null,minimal:null}. SDK-serialized outbound JSON sends MINIMAL instead of LOW on both Google and Vertex; 2 failed, 37 passed. Command from packages/ai: npx tsx ../../node_modules/vitest/dist/cli.js --run test/google-vertex-gemma4-thinking.test.ts. Existing original MINIMAL and explicit wire override cases remain green. AC2 reopened; prior completion/summary is superseded pending routing the lowest supported effort through getGoogleThinkingLevel. No lifecycle change or live provider validation.

Accepted AC2 correction published at code 88931cc06099d6fedd3077b9f0499ef34ddbe0e0: getGoogleDisabledThinkingConfig now resolves the lowest supported enabled effort via getGoogleThinkingLevel before using the existing no-supported-effort family fallback. Flash {off:null,minimal:null} selects low and SDK-serialized off JSON is exactly {thinkingLevel:"LOW"} on Google and Vertex, with no includeThoughts or thinkingBudget. Original Flash {off:null} off/minimal MINIMAL requests, recognized explicit wire overrides, legacy 2.5 default/custom-zero/off budgets and other existing matrix cases remain green. Public API, provider selection and auth untouched. Updated docs/google-thinking-levels.md and AI fragment to distinguish supported minimal from supported low.
Negative control: before production change, the two new Google/Vertex serialized off fixtures failed (actual MINIMAL, expected LOW), with 37 other cases passing; red evidence published at 9687b1b8a1ff448f6cf070d992872ed76c13f74f. After change: 72/72 focused tests pass. Reproduce from packages/ai: npx tsx ../../node_modules/vitest/dist/cli.js --run test/google-vertex-gemma4-thinking.test.ts test/google-shared-convert-tools.test.ts test/google-vertex-api-key-resolution.test.ts. Matrix alone passes 39/39 with --sequence.shuffle --sequence.seed=54 and =540. npm run check exit 0: 926 files/no format fixes, test-policy, typecheck, installer, 31 push-guard cases and browser smoke. Full output inspected. Existing API-key mock FinishReason and Gemma payload-captured stderr remain known test limits; no live-provider or corpus replay claimed. Dependencies reused only via temporary node_modules link after byte-identical lockfile verification; link removed, no dependency changes. Candidate direct remote branch verified and code workspace clean. Prior AC2 completion claims superseded by this evidence; fresh independent review pending. No main, lifecycle, ownership, activation or release action.

Authorized branch integration complete: ordinary git merge --no-edit of exact published main 31e8c95123e7343ae4ad3197e94960a136a8a6d0 into correction candidate 88931cc06099d6fedd3077b9f0499ef34ddbe0e0 produced combined Episode HEAD 040f2e999df24c4da315c05646882180fba68afd, without conflicts or rebase. Verified merge parent order: correction candidate first, exact main second. All six PAPI-54 code/test/docs/fragment blobs are byte-identical to the correction candidate. The only composition delta is PAPI-70 writable-file restore guard, its tests and coding-agent fragment; all three blobs exactly match the approved main parent. No speculative conflict edits or additional behavior changes.
Validated this actual combined HEAD (not stale pre-merge evidence): from packages/ai, npx tsx ../../node_modules/vitest/dist/cli.js --run test/google-vertex-gemma4-thinking.test.ts test/google-shared-convert-tools.test.ts test/google-vertex-api-key-resolution.test.ts passed 72/72. Matrix alone passed 39/39 for both --sequence.shuffle --sequence.seed=54 and =540. From repo root, npm run check exited 0: 926 files/no fixes, test-policy against 31e8c95123e7343ae4ad3197e94960a136a8a6d0, typecheck, installer, 31 push-guard cases and browser-smoke. Full check output inspected. Existing FinishReason mock/payload-captured stderr remains the previously recorded coverage limit; no live-provider, corpus replay or new PAPI-70 runtime-test claim. Temporary node_modules reuse was removed after byte-identical lockfile verification; no dependency changes.
Published combined HEAD only to the existing Episode branch JLanders/prime-agent-papi-54-episode-92eef1b8 without force; direct remote verified 040f2e999df24c4da315c05646882180fba68afd, code tree clean. No main merge, lifecycle, ownership, runtime activation or release action. This evidence extends the correction candidate for existing independent review; prior regression/negative-control evidence remains applicable through unchanged PAPI-54 blobs.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Google and Vertex select family-supported thinking levels, including the lowest supported effort without thought output when off is unavailable. Explicit wire overrides and legacy budgets, including zero, are preserved. Approved main fast-forward 31e8c95123e7343ae4ad3197e94960a136a8a6d0 -> 040f2e999df24c4da315c05646882180fba68afd: normal push succeeded and local, upstream, and direct remote main matched. Independent reviewer sub-1b9e182d found no material defect on that exact combined head (owner log f9ba0d68); all six PAPI-54 files matched the reviewed correction and the PAPI-70 guard/test/fragment matched main. Episode validation: 72/72 focused offline tests, 39/39 at each shuffle seed 54 and 540, and npm run check including test-policy passed. Reviewer inspected evidence and did not rerun tests. No live-provider or corpus replay, backport, runtime activation, or release.
<!-- SECTION:FINAL_SUMMARY:END -->
