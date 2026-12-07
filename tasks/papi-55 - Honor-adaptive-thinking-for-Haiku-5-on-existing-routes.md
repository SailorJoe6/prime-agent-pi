---
id: PAPI-55
title: Honor adaptive thinking for Haiku 5 on existing routes
status: In Planning
assignee: []
created_date: '2026-11-22T22:19:00Z'
updated_date: '2026-12-07T02:41:00Z'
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
- [ ] #1 For each supported Haiku route a captured fixture request represents the selected level as adaptive effort.
- [ ] #2 Explicit off is disabled rather than implicit medium; a legacy model retains its existing request shape.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Use upstream #3756 (`1cc6103a`) as the request contract. In `anthropic.ts` and `amazon-bedrock.ts`, recognize Haiku 5.x in the existing adaptive guards (Anthropic dashed/dotted ID; Bedrock normalized ID or display name). Reuse each route’s effort mapping and display policy. Selected supported levels send adaptive thinking and `output_config.effort`, not a token budget. Preserve existing adaptive families and do not classify Haiku as always-on.
2. Preserve the Anthropic explicit-disabled path. On Bedrock, carry explicit `off` through the simple wrapper and handle it before effort mapping: Haiku 5.x sends only `thinking: { type: "disabled" }` in additional model request fields, with no effort, budget, or interleaved beta. Keep omitted reasoning distinct from explicit off on Bedrock, and keep legacy off and budget-based behavior unchanged. Do not change provider selection, catalog entries, cache behavior, or transcript parsing/serialization; the pinned `efb25e2b` Bedrock event reference is context, not an event-porting task.
3. Extend the existing Anthropic and Bedrock offline payload suites at the SDK request boundary. Exercise both routes through their simple adapters with distinct supported effort levels and explicit off. Cover Anthropic dotted/dashed IDs and Bedrock prefixed ID and display-name fallback; retain Haiku 4.5 budget/off and an existing adaptive-family control. Check actual payload fields, including absence of effort for off; use no real credentials or provider requests. Break each material behavior to show its regression fails, restore production, run modified suites from `packages/ai`, and run `npm run check` and `npm run check:test-policy`. Add one `packages/ai/.changes/` fragment describing the user-visible fix.
<!-- SECTION:PLAN:END -->
