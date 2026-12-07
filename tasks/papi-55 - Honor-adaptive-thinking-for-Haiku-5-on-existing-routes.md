---
id: PAPI-55
title: Honor adaptive thinking for Haiku 5 on existing routes
status: Done
assignee: []
created_date: '2026-11-22T22:19:00Z'
updated_date: '2026-12-07T03:02:00Z'
labels: []
milestone: m-2
dependencies: []
references:
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/1cc6103a4caa8097a848a723433897fd6dbdf033
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/efb25e2be62507f8a13a157545d031da213abac9/crates/pa-ai/src/providers/bedrock/events.rs
documentation:
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/dfba53a40c277c8341930024b014ffbdaf7e1e68/docs/upstream-feature-inventory.md#adapter-and-mcp-findings
type: feature
ordinal: 55000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Apply Haiku 5.x adaptive effort on the existing Anthropic and Bedrock routes. Keep earlier models’ valid controls, transcript formats and provider choice.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 For each supported Haiku route a captured fixture request represents the selected level as adaptive effort.
- [x] #2 Explicit off is disabled rather than implicit medium; a legacy model retains its existing request shape.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Use upstream #3756 (`1cc6103a`) as the request contract. In `anthropic.ts` and `amazon-bedrock.ts`, recognize Haiku 5.x in the existing adaptive guards (Anthropic dashed/dotted ID; Bedrock normalized ID or display name). Reuse each route’s effort mapping and display policy. Selected supported levels send adaptive thinking and `output_config.effort`, not a token budget. Preserve existing adaptive families and do not classify Haiku as always-on.
2. Preserve the Anthropic explicit-disabled path. On Bedrock, carry explicit `off` through the simple wrapper and handle it before effort mapping: Haiku 5.x sends only `thinking: { type: "disabled" }` in additional model request fields, with no effort, budget, or interleaved beta. Keep omitted reasoning distinct from explicit off on Bedrock, and keep legacy off and budget-based behavior unchanged. Do not change provider selection, catalog entries, cache behavior, or transcript parsing/serialization; the pinned `efb25e2b` Bedrock event reference is context, not an event-porting task.
3. Extend the existing Anthropic and Bedrock offline payload suites at the SDK request boundary. Exercise both routes through their simple adapters with distinct supported effort levels and explicit off. Cover Anthropic dotted/dashed IDs and Bedrock prefixed ID and display-name fallback; retain Haiku 4.5 budget/off and an existing adaptive-family control. Check actual payload fields, including absence of effort for off; use no real credentials or provider requests. Break each material behavior to show its regression fails, restore production, run modified suites from `packages/ai`, and run `npm run check` and `npm run check:test-policy`. Add one `packages/ai/.changes/` fragment describing the user-visible fix.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Accepted code candidate: 9856f30a445595168924aafc0df1a811b40670cd, based on 30b61e70ffa8532d669248367d45b5278633b58d. Published on JLanders/prime-agent-papi-55-episode-0dc9f978; no merge or runtime activation is claimed.

Episode execution evidence (offline): modified Anthropic suite passed 24 tests and Bedrock suite passed 66 tests. Combined 90/90 passed with shuffle seeds 55, 155, and 255. Reproduce from packages/ai: `npx tsx ../../node_modules/vitest/dist/cli.js --run test/anthropic-thinking-disable.test.ts test/bedrock-thinking-payload.test.ts --sequence.shuffle --sequence.seed=SEED`. Anthropic captured actual HTTP requests on local port 0; Bedrock inspected actual ConverseStreamCommand.input in mocked SDK send. No real provider credentials, paid tokens, or live-provider validation.

Mutation evidence, with all production mutations restored before final validation: Anthropic adaptive recognition removal, fixed-medium effort, and disabled-thinking suppression each produced three failing Haiku 5 cases. Bedrock constant-medium effort produced 13 failures; combined adaptive-recognition removal and simple-wrapper off erasure produced seven; disabled payload removal produced five. Final restored-production `npm run check` passed with no fixes; `npm run check:test-policy` and `git diff --check` passed. The existing primary node_modules was temporarily linked for validation, then the link was removed; no dependency or lockfile changes.

Acceptance evidence: both existing routes represent selected supported Haiku 5 levels as adaptive effort. Explicit off emits disabled without effort or budget; Bedrock omitted reasoning remains distinct from explicit off. Legacy Haiku/Sonnet budget/off and existing adaptive-family controls remain covered. Candidate files: packages/ai/src/providers/anthropic.ts; packages/ai/src/providers/amazon-bedrock.ts; packages/ai/test/anthropic-thinking-disable.test.ts; packages/ai/test/bedrock-thinking-payload.test.ts; packages/ai/.changes/papi-55-haiku-adaptive-thinking.md; docs/haiku-5-thinking.md. The documentation records behavior, reproduction, and validation limits.

Independent review evidence (separate from Episode test execution): openai-codex/gpt-6.2-astra reviewed exact candidate 9856f30a445595168924aafc0df1a811b40670cd against 30b61e70ffa8532d669248367d45b5278633b58d, inspected both routes and the validation evidence, and found no material defect. The reviewer did not rerun tests.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Source integration for upstream v0.10.2: main fast-forwarded from 30b61e70ffa8532d669248367d45b5278633b58d to 9856f30a445595168924aafc0df1a811b40670cd; direct remote main verified. Offline SDK request captures on the existing Anthropic and Bedrock routes showed selected Haiku 5.x levels use adaptive effort, explicit off disables thinking without effort, and legacy Haiku 4.5 retains its request shape. Bedrock omission remains distinct from off. Both acceptance criteria met. The Episode passed 90/90 tests on each of seeds 55, 155 and 255, verified recognition/effort/off mutations and passed npm run check and npm run check:test-policy. Independent openai-codex/gpt-6.2-astra review inspected the exact candidate and evidence, found no material defect and did not rerun tests. No live provider acceptance, runtime activation, release or backport is claimed.
<!-- SECTION:FINAL_SUMMARY:END -->
