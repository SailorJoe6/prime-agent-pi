---
id: PAPI-47
title: >-
  Honor endpoint thinking-signature requirements for unsigned
  Anthropic-compatible history
status: Done
assignee: []
created_date: '2026-11-22T22:19:00Z'
updated_date: '2026-12-07T03:56:00Z'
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
- [x] #1 An unsigned fixture reasoning block stays reasoning on a non-signing endpoint.
- [x] #2 On a signature-required endpoint it is omitted, not re-emitted as visible assistant text.
- [x] #3 Ordinary text survives both.
- [x] #4 With the same unsigned history, explicit false on a Claude model retains the thinking block without a signature; explicit true on a non-Claude compatible model omits the block without converting it to text. Omitting the override restores the model default.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Use the pinned upstream Anthropic resolver and request converter as the parity reference. Add optional `compat.requiresThinkingSignature` to `AnthropicMessagesCompat` and the existing AI and coding-agent model compatibility schemas so configured models and overrides keep both `true` and `false`. In the Anthropic Messages adapter, honor an explicit boolean first; otherwise require a signature if `model.provider === "anthropic"` or the model ID contains `claude` case-insensitively. Leave the API identifier, provider selection, catalog, and other compatibility defaults unchanged.
2. Apply the result only to unsigned thinking replay in the existing Anthropic request converter. For same-model history that reaches conversion after `transformMessages`, treat a missing, empty, or whitespace-only signature as unsigned. Replay nonblank unsigned thinking as a `thinking` block without a `signature` field on non-signing endpoints; omit the block on signing endpoints, never convert it to assistant text. Preserve ordinary text and existing empty-turn handling. Keep persisted transcripts, cross-model handoff, signed/redacted handling, and other adapters unchanged; TASK-1 owns signed-block replay repairs.
3. Use existing offline Anthropic request fixtures to capture the outbound payload for the same mixed thinking/text history: default non-Claude compatible endpoint retains unsigned thinking; default Anthropic provider with a neutral ID and default compatible endpoint with a mixed-case Claude ID each drop it. Explicit `false` on Claude retains it and explicit `true` on a non-Claude compatible endpoint drops it; removing each override restores the fallback. Assert no signature key when retained, no leaked thinking as text, unchanged ordinary text, unchanged source history, and a signed/redacted preservation control. Exercise both boolean overrides through the existing model-registry configuration path. No live credentials or provider calls.
4. Document the model compatibility option and add the appropriate package changelog fragments. Run each modified test file directly from its package, show the regression fails on the old conversion or with the precedence rule disabled, and run `npm run check` and `npm run check:test-policy`.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Implementation candidate: be6cc4925d3785168da20d712da8d9af2bd3bb8b on JLanders/prime-agent-papi-47-episode-3e86ab18. Non-force code push succeeded; git ls-remote verified that exact SHA. No merge or runtime activation performed.

Added compat.requiresThinkingSignature to the public Anthropic compatibility type and both model compatibility schemas. Explicit true/false wins; absent override defaults to requiring signatures for provider anthropic or a model ID containing claude case-insensitively. Request conversion retains unsigned nonblank thinking without a signature on non-signing endpoints and omits it on signing endpoints, never converting it to visible assistant text. Missing, empty and whitespace-only signatures are covered. Ordinary text, source history, signed and redacted blocks remain unchanged in the request fixtures. Persisted transcripts, cross-model transform behavior and other adapters were not changed. TASK-1 signed replay repairs remain out of scope. Updated packages/coding-agent/docs/models.md and both package changelog fragments.

Completed validation:
- From packages/ai: npx tsx ../../node_modules/vitest/dist/cli.js --run test/anthropic-thinking-disable.test.ts: 30 passed. The same full file passed independently with --sequence.shuffle --sequence.seed=47, then 471, then 472. New six-case request matrix covers default non-signing, Anthropic neutral ID, mixed-case Claude ID, explicit false on Claude, restored Claude default, explicit true on non-Claude, plus each unsigned signature form and signed/redacted controls.
- From packages/coding-agent: npx tsx ../../node_modules/vitest/dist/cli.js --run test/model-registry.test.ts test/catalog-compat.test.ts: 75 passed. Both boolean values survive configured-model inheritance, overrides and public catalog serialization/parsing.
- Initial registry run before full catalog asset generation had 57 passed / 8 failed because catalog models were missing; both new cases passed. npm run catalog:assets then generated actual assets (1369 models, 42 transport tuples, 69 MCP services), and the complete focused suites passed. Generated assets were not committed.
- Mutation proofs, all restored: restoring old conversion failed all six PAPI-47 request cases; disabling explicit boolean precedence failed both override cases; deleting the compatibility field during merge failed both registry cases; omitting the AI schema property failed both catalog parsing cases. These were deliberate negative controls, not retries.
- Root npm run check passed (Biome, check:test-policy, tsgo, installer, 31 push-guard cases, browser smoke). The mandatory pre-commit npm run check also passed with no fixes. Separate npm run check:test-policy passed. git diff --check passed. Local logs: /tmp/papi-47-check.log, /tmp/papi-47-code-commit.log, /tmp/papi-47-ai-test.log, /tmp/papi-47-ai-mutation.log, /tmp/papi-47-ai-precedence-mutation.log, /tmp/papi-47-ai-seed47.log, /tmp/papi-47-ai-seed471.log, /tmp/papi-47-ai-seed472.log.

This records implementation and completed validation only. Status, acceptance criterion checkboxes, final summary and all other task fields remain unchanged. Independent review is not claimed.

After the implementation evidence above was recorded, openai-codex/gpt-6.2-astra independently reviewed be6cc4925d3785168da20d712da8d9af2bd3bb8b. The reviewer inspected code, fixtures and logs, without rerunning tests. The one documentation finding was resolved at c79a091d42681e90fa0d0e20681f7f6e17b1e9fa: the no-visible-text guarantee is for same-model replay; cross-model behavior is unchanged. The reviewer verified the doc-only delta, unchanged runtime/test blobs and no outstanding findings at that exact commit. Main fast-forwarded from 9856f30a445595168924aafc0df1a811b40670cd to c79a091d42681e90fa0d0e20681f7f6e17b1e9fa; local, upstream and direct remote main verified.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Merged to main at c79a091d42681e90fa0d0e20681f7f6e17b1e9fa for v0.10.2 source parity. Same-model unsigned thinking is retained without a signature on non-signers and omitted without text conversion on signers. Explicit booleans override provider/model defaults; ordinary text, source history and signed/redacted behavior are preserved. Offline request and configuration coverage: 30 AI and 75 registry/catalog tests passed, with three additional AI shuffle runs and four restored negative controls. Full check and test-policy passed on the implementation; the final doc-only commit passed its mandatory hook. Independent Astra review closed without findings. No live provider validation, backport, activation or release.
<!-- SECTION:FINAL_SUMMARY:END -->
