---
id: PAPI-82
title: Honor reported usage cost on compatible gateways
status: In Design
assignee: []
created_date: '2026-12-07T17:10:00Z'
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
- [ ] #1 A synthetic non-OpenRouter compatible stream with positive reported usage.cost records that total and a consistent component sum.
- [ ] #2 Missing or zero reported cost retains existing estimate behavior; preserve current BYOK upstream-plus-fee semantics and OpenRouter controls.
- [ ] #3 An offline stream-boundary regression fails with the original provider gate.
<!-- AC:END -->
