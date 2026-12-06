---
id: PAPI-77
title: Honor explicit model output limits in OpenAI Completions
status: Done
assignee: []
created_date: '2026-12-06T18:22:00Z'
updated_date: '2026-12-06T19:50:00Z'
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
- [x] #1 On the OpenAI Completions path, registry-loaded explicit maxTokens for a custom model and a per-model override both reach the actual SDK request unchanged above 32000.
- [x] #2 The same request capture verifies an unoverridden catalog model remains capped at 32000, omitted configuration keeps its existing default, an explicit smaller configured value is preserved, and an explicit per-request value keeps precedence.
- [x] #3 A credential-free local regression through the actual registry and SDK request fails before the fix and passes after it; record exact release-line patch and test/review evidence.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. In an isolated checkout based on Pi `33fe25948315baf8b238be48d6886f73fc078844`, add a credential-free regression in the existing model-registry suite. Load temporary `models.json` via the real registry, then capture the JSON body produced by the real OpenAI Completions SDK with a local fixture or intercepted transport. Show RED for explicit `131072` on both a custom model and a per-model override: the baseline sends `32000`.
2. Preserve whether `maxTokens` was explicitly configured through the registry-to-adapter path. On OpenAI Completions, apply request override first, explicit model configuration second, and the existing default or catalog ceiling otherwise. Do not infer intent from the numeric value or lift the ceiling for other adapters. Keep the adapter's existing choice of SDK request field and public extension behavior.
3. Show GREEN on the same request capture: `131072` for both configured cases, `32000` for the unoverridden catalog case, `16384` for omitted custom config, `8000` for the smaller explicit case, and `64000` when set per request. Run the changed suite and relevant adapter tests directly, plus `npm run check` and `npm run check:test-policy`. Add the required user-facing changelog fragment. Record the exact base and patch, RED/GREEN output, and independent same-provider review for Builder. No later-main changes, other-provider fixes, or release actions.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Source implementation complete on `release/pi-0.10.0.3` at `fcb3bb7f88e31be8b42d33d1f26136e80c9993e2` (tree `40e494133e02eecd1eefbc20f1593e364e7bb439`). Independently accepted PAPI-77 source `c9c65703b93e644038ef96680008864a0249b8d1` is a merge parent. The combined tree includes the verified test-only PAPI-77 loopback fixture from `63e2411bf21543a50495d03d373ac3655d45de67` and the PAPI-71 test-only deferred-admission repair (combined source packet records applied-blob provenance). Astra reviewed the exact combined commit and found no new cross-patch regression in the selected source scope.

Real ModelRegistry → completeSimple → OpenAI SDK POST captures both explicit limits at 131072, catalog default 32000, omitted default 16384, smaller explicit limit 8000, and per-request precedence at 64000, with mutually exclusive token fields. The test-only cap mutant sent 32000 for both explicit cases; the separate precedence mutant sent 131072 instead of 64000. The original second global fetch remains unattributed; the request-bound loopback fixture verifies exactly one owned POST and its body without a shared global count.

Combined source: 98 AI + 426 coding-agent cases passed each direct, shuffle seed 17 and seed 41; full check and normal pre-commit hook passed. Earlier failed/inconclusive runs were retained. This closeout does not certify main integration, package qualification, publication of a release, or runtime activation.
<!-- SECTION:NOTES:END -->
