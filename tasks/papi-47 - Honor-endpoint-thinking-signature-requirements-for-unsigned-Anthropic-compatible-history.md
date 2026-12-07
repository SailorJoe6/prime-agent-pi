---
id: PAPI-47
title: >-
  Honor endpoint thinking-signature requirements for unsigned
  Anthropic-compatible history
status: In Planning
assignee: []
created_date: '2026-11-22T22:19:00Z'
updated_date: '2026-12-07T03:26:00Z'
labels: []
milestone: m-2
dependencies: []
references:
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/ea9d9602ec0938d9e454e8963107cd85af1565c6/crates/pa-ai/src/providers/anthropic/convert.rs
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/6cd28f90e2391441850485c94b3ff099f579ef7a/packages/ai/src/providers/anthropic.ts
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/e3e21add5aacaaa42a5937505b3ed311ad9f1bfd/crates/pa-ai/src/providers/anthropic/mod.rs#L161-L182
documentation:
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/dfba53a40c277c8341930024b014ffbdaf7e1e68/docs/upstream-feature-inventory.md#adapter-and-mcp-findings
type: feature
ordinal: 47000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
For unsigned reasoning in Anthropic-compatible history, resolve the signature requirement per model. An explicit requiresThinkingSignature boolean wins. When omitted, the Anthropic provider or a model ID containing Claude (case-insensitive) requires a signature. Preserve adapter IDs, ordinary text and persisted transcripts; signed-block replay repairs stay in TASK-1.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 An unsigned fixture reasoning block stays reasoning on a non-signing endpoint.
- [ ] #2 On a signature-required endpoint it is omitted, not re-emitted as visible assistant text.
- [ ] #3 Ordinary text survives both.
- [ ] #4 With the same unsigned history, explicit false on a Claude model retains the thinking block without a signature; explicit true on a non-Claude compatible model omits the block without converting it to text. Omitting the override restores the model default.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Use the pinned upstream Anthropic resolver and request converter as the parity reference. Add optional `compat.requiresThinkingSignature` to `AnthropicMessagesCompat` and the existing AI and coding-agent model compatibility schemas so configured models and overrides keep both `true` and `false`. In the Anthropic Messages adapter, honor an explicit boolean first; otherwise require a signature if `model.provider === "anthropic"` or the model ID contains `claude` case-insensitively. Leave the API identifier, provider selection, catalog, and other compatibility defaults unchanged.
2. Apply the result only to unsigned thinking replay in the existing Anthropic request converter. For same-model history that reaches conversion after `transformMessages`, treat a missing, empty, or whitespace-only signature as unsigned. Replay nonblank unsigned thinking as a `thinking` block without a `signature` field on non-signing endpoints; omit the block on signing endpoints, never convert it to assistant text. Preserve ordinary text and existing empty-turn handling. Keep persisted transcripts, cross-model handoff, signed/redacted handling, and other adapters unchanged; TASK-1 owns signed-block replay repairs.
3. Use existing offline Anthropic request fixtures to capture the outbound payload for the same mixed thinking/text history: default non-Claude compatible endpoint retains unsigned thinking; default Anthropic provider with a neutral ID and default compatible endpoint with a mixed-case Claude ID each drop it. Explicit `false` on Claude retains it and explicit `true` on a non-Claude compatible endpoint drops it; removing each override restores the fallback. Assert no signature key when retained, no leaked thinking as text, unchanged ordinary text, unchanged source history, and a signed/redacted preservation control. Exercise both boolean overrides through the existing model-registry configuration path. No live credentials or provider calls.
4. Document the model compatibility option and add the appropriate package changelog fragments. Run each modified test file directly from its package, show the regression fails on the old conversion or with the precedence rule disabled, and run `npm run check` and `npm run check:test-policy`.
<!-- SECTION:PLAN:END -->
