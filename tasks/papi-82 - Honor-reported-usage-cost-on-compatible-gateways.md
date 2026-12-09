---
id: PAPI-82
title: Honor reported usage cost on compatible gateways
status: Done
assignee: []
created_date: '2026-12-07T17:10:00Z'
updated_date: '2026-12-09T18:12:00Z'
labels: []
milestone: m-2
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.2
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/ea9d9602ec0938d9e454e8963107cd85af1565c6/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/8e12740b1aacfcf3c981a2a172ea18c357ca1daf
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/ai/src/providers/openai-completions.ts
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: bug
ordinal: 82000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable v0.10.2 (#3758). Pi openai-completions.ts:1239 gates its existing reported-cost helper on provider === openrouter. Compatible gateways such as custom LiteLLM routes therefore keep a catalog estimate even when they return positive usage.cost. No existing native outcome covers this; source-confirmed, no live billing or test execution claimed.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A synthetic non-OpenRouter compatible stream with positive reported usage.cost records that total and a consistent component sum.
- [x] #2 Missing or zero reported cost retains existing estimate behavior; preserve current BYOK upstream-plus-fee semantics and OpenRouter controls.
- [x] #3 An offline stream-boundary regression fails with the original provider gate.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Extend the existing offline OpenAI Completions stream suite (`packages/ai/test/openai-completions-tool-choice.test.ts`, #3758) with a synthetic non-OpenRouter compatible route. Feed a terminal usage chunk with a positive numeric `usage.cost` distinct from the catalog estimate. Assert the settled assistant usage total and the sum of input/output/cache-read/cache-write costs. Add missing/zero controls on the same route and retain the existing OpenRouter reported-cost, BYOK upstream-plus-fee, and served-tier controls.
2. In `packages/ai/src/providers/openai-completions.ts`, honor positive reported cost on compatible streams and reuse the existing component apportionment. Keep OpenRouter's BYOK interpretation specific to OpenRouter. Missing or zero reported cost retains the current estimate behavior. Do not change routing, auth, schemas, or other adapters. Add a short `packages/ai/.changes/` fragment for the user-visible fix.
3. Prove the positive case fails at the settled usage assertion with the original provider gate and passes when the fix is restored; keep the controls green. Run the changed stream suite offline from `packages/ai`, then `npm run check` and `npm run check:test-policy`. Record the source revision and red/green outcomes. No live billing or release-parity claim.
<!-- SECTION:PLAN:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Merged ff4067c3b47c2d0adaa3764a13de6f6218e36656 (tree 91623e0c4864465135261bb58db2b27f04c449e6). The offline OpenAI Completions stream suite verifies compatible-gateway usage.cost and the component sum, missing/zero estimate fallback, unchanged OpenRouter BYOK upstream cost plus fee, and OpenAI served-tier pricing on estimates only. The original provider gate failed the positive-cost regression; the first candidate failed the overridden OpenAI priority-tier regression by doubling the reported cost. The corrected candidate passed all 58 cases, full npm run check, test policy, and pre-commit checks. Independent review covered the exact candidate and evidence. No live billing or service acceptance was tested, and no release, activation, or full parity is claimed.
<!-- SECTION:FINAL_SUMMARY:END -->
