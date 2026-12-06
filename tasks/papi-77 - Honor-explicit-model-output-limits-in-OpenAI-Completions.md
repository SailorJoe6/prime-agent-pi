---
id: PAPI-77
title: Honor explicit model output limits in OpenAI Completions
status: In Planning
assignee: []
created_date: '2026-12-06T18:22:00Z'
updated_date: '2026-12-06T18:42:00Z'
labels: []
milestone: m-0
dependencies: []
references:
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/767cb53d21f7565f833a1b4bc49795471474e93f
  - https://github.com/PrimeIntellect-ai/prime-agent/issues/755
type: bug
ordinal: 77000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Upstream v0.10.0 (763094e1b6a7c17450ee8399b06cda1853847ca5, fix 767cb53d21f7565f833a1b4bc49795471474e93f) preserves explicitly configured models.json maxTokens on provider requests. Pi release candidate 33fe25948315baf8b238be48d6886f73fc078844 loads 131072 for both a custom model and a per-model override, but its OpenAI Completions SDK request sends 32000. Restore explicit configuration fidelity on this supported adapter. Keep the catalog/default ceiling and existing per-request precedence. Use the pinned release lineage for the reviewed Builder patch, separate from later main and PAPI-24. No other provider claims or release changes.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 On the OpenAI Completions path, registry-loaded explicit maxTokens for a custom model and a per-model override both reach the actual SDK request unchanged above 32000.
- [ ] #2 The same request capture verifies an unoverridden catalog model remains capped at 32000, omitted configuration keeps its existing default, an explicit smaller configured value is preserved, and an explicit per-request value keeps precedence.
- [ ] #3 A credential-free local regression through the actual registry and SDK request fails before the fix and passes after it; record exact release-line patch and test/review evidence.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. In an isolated checkout based on Pi `33fe25948315baf8b238be48d6886f73fc078844`, add a credential-free regression in the existing model-registry suite. Load temporary `models.json` via the real registry, then capture the JSON body produced by the real OpenAI Completions SDK with a local fixture or intercepted transport. Show RED for explicit `131072` on both a custom model and a per-model override: the baseline sends `32000`.
2. Preserve whether `maxTokens` was explicitly configured through the registry-to-adapter path. On OpenAI Completions, apply request override first, explicit model configuration second, and the existing default or catalog ceiling otherwise. Do not infer intent from the numeric value or lift the ceiling for other adapters. Keep the adapter's existing choice of SDK request field and public extension behavior.
3. Show GREEN on the same request capture: `131072` for both configured cases, `32000` for the unoverridden catalog case, `16384` for omitted custom config, `8000` for the smaller explicit case, and `64000` when set per request. Run the changed suite and relevant adapter tests directly, plus `npm run check` and `npm run check:test-policy`. Add the required user-facing changelog fragment. Record the exact base and patch, RED/GREEN output, and independent same-provider review for Builder. No later-main changes, other-provider fixes, or release actions.
<!-- SECTION:PLAN:END -->
