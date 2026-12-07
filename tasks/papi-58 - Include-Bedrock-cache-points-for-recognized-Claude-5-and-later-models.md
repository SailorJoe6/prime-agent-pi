---
id: PAPI-58
title: Include Bedrock cache points for recognized Claude 5 and later models
status: Done
assignee: []
created_date: '2026-11-22T23:25:00Z'
updated_date: '2026-12-07T02:33:00Z'
labels: []
milestone: m-2
dependencies: []
references:
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/100e7053374b2bac188387652397820564cf92df/crates/pa-ai/src/providers/bedrock/convert.rs#L75-L105
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/100e7053374b2bac188387652397820564cf92df/crates/pa-ai/src/providers/bedrock/convert.rs#L490-L519
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/6cd28f90e2391441850485c94b3ff099f579ef7a/packages/ai/src/providers/amazon-bedrock.ts#L597-L611
documentation:
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/977e7a68c68068e159efa2d8a8e77b25841c8aed/docs/upstream-feature-inventory.md#adapter-and-mcp-findings
  - docs/bedrock-prompt-caching.md
modified_files:
  - packages/ai/src/providers/amazon-bedrock.ts
  - packages/ai/test/bedrock-thinking-payload.test.ts
  - docs/bedrock-prompt-caching.md
  - packages/ai/.changes/papi-58-bedrock-cache.md
type: feature
ordinal: 58000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
v0.10.2 extends the Bedrock model match used when converting a request. Pi already places cache points for eligible older models. Preserve that placement and retention behavior; no billing, signing, credential-profile or service-side claims.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 In an offline request with a short system prompt and final user message, recognized Claude Sonnet 5 and Opus 10 fixtures receive default cache points at both positions with short retention. Long retention adds the one-hour TTL.
- [x] #2 Retention none emits no cache points. Ending on an assistant message adds no final message point. A supported Claude 4 fixture keeps its previous behavior; an unsupported 3.5 Sonnet fixture gains no point. No request is sent.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Extend `supportsPromptCaching` in `packages/ai/src/providers/amazon-bedrock.ts` using the pinned upstream Bedrock converter as the reference. Use the existing normalized model ID and display-name candidates and recognize the numeric major generation after `claude-<family>-` for Fable, Mythos, Opus, Sonnet and Haiku, enabling cache points at generation 5 or later (including two-digit generations). Keep the current Claude 4, 3.7 Sonnet, 3.5 Haiku and force-override behavior. Do not change cache-point placement, retention, or routing.
2. In the existing `bedrock-thinking-payload.test.ts` suite, capture the outbound request shape before transport with a mocked Bedrock client. For Sonnet 5 and Opus 10, assert that short retention appends a default cache point after the short system text and at the end of the final user message, with no explicit TTL; long retention adds the one-hour TTL to both. Use the model ID and normalized display-name paths. Assert that `none` emits no cache points and a final assistant message gets no final-message cache point while eligible system caching remains. Keep a supported Claude 4 control and an unsupported Claude 3.5 Sonnet control. No AWS requests or credentials; the assertions prove request shape only.
3. Show the new positive cases fail without the eligibility change, then run the modified Vitest file directly from `packages/ai` and `npm run check` (including test policy). Add a short `packages/ai/.changes/` fragment for the adapter change. No catalog, signing, credential-profile, billing, or service-side work.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Implemented the pinned upstream generation match for Fable/Mythos/Opus/Sonnet/Haiku >=5 without changing placement/retention/routing. Offline red/green evidence: from packages/ai, `npx tsx ../../node_modules/vitest/dist/cli.js --run test/bedrock-thinking-payload.test.ts` failed 15 new positive cases before the source change (40 passed), then passed all 55 after it. Tests cover IDs and normalized display names, two-digit generations, short/long/none, assistant-ending messages, legacy supported models and unsupported controls. Corrected the SDK mock ONE_HOUR value to the actual SDK literal `1h`. No AWS requests or credentials. Added docs/bedrock-prompt-caching.md and packages/ai/.changes/papi-58-bedrock-cache.md. Full repository check is running.

Validation complete: all 55 tests passed again after Biome formatting. `npm run check` exited 0: Biome, check:test-policy, tsgo --noEmit, installer, push-guard (31 cases), browser-smoke. Reused the primary checkout node_modules through a temporary local symlink; no dependency or catalog files changed. Both acceptance criteria are supported by offline outbound request-shape assertions only.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Extended Bedrock cache eligibility to numeric generations >=5 for recognized Claude families using existing normalized ID/name candidates. Kept previous model matching, cache positions and retention behavior unchanged. Added offline regression coverage, adapter documentation and an ai changelog fragment. The Episode reported 55 passing offline request tests, 15 expected failures without the eligibility change, and a passing npm run check. Independent Astra review found no material defects and independently passed the read-only test-policy and diff checks; it did not rerun the focused suite or full check. No live AWS or billing claims. Approved candidate 30b61e70ffa8532d669248367d45b5278633b58d was fast-forwarded from 040f2e999df24c4da315c05646882180fba68afd onto main and verified on the remote.
<!-- SECTION:FINAL_SUMMARY:END -->
