---
id: PAPI-77
title: Honor explicit model output limits in OpenAI Completions
status: In Design
assignee: []
created_date: '2026-12-06T18:22:00Z'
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
