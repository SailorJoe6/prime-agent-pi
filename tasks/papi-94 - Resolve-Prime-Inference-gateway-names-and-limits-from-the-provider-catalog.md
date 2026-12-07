---
id: PAPI-94
title: Resolve Prime Inference gateway names and limits from the provider catalog
status: In Design
assignee: []
created_date: '2026-12-07T17:11:00Z'
labels: []
milestone: m-8
dependencies:
  - PAPI-93
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.7
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/e955fba0803be8450ade01644e3d8082052ae763/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/df4ba196f0bf096995af8fb9036229da62863055
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/7c535beb0a3f8e91d45ab8f475ac2f7551730662
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/e955fba0803be8450ade01644e3d8082052ae763/crates/pa-models/src/prime_inference.rs
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/e955fba0803be8450ade01644e3d8082052ae763/crates/pa-models/tests/refresh_compat.rs
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/provider-model-catalog.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/model-catalog-cache.ts
documentation:
  - doc-2
  - docs/product-contract.md
type: bug
ordinal: 94000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable v0.10.7 #4354/#4358. Pi e5c4410a5555fec75e1410d86511af48abe0cbdc buildPrimeInferenceModels consults only bundled Prime Inference templates, never the runtime provider catalog; unknown null-spec rows are dropped and names fall back to raw IDs. provider-model-catalog.ts and model-registry.ts already load a separate runtime catalog, but no metadata join/reparse exists. Adopt trustworthy model shape without changing Prime Inference endpoint/provider/pricing or importing native thinking maps unsupported by the gateway. Existing PAPI-42 is serving-label display only and PAPI-43 is account grants; neither covers this. Follow docs/product-contract.md.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 For missing metadata with no compiled Prime template, resolve native provider/id first, then native dot-to-dash model versions, then full-ID aggregator matches. Live data and compiled templates retain precedence. Adopt context/output/input/reasoning; adopt native clean names only when the endpoint omits its name; avoid vendor-prefixed aggregator names.
- [ ] #2 Preserve Prime Inference identity, URL, API, pricing, compat and configured overrides. Do not import unconfirmed native thinking-level maps; only live route declarations or valid gateway templates authorize reasoning controls. Unmatched rows retain conservative usable specs.
- [ ] #3 Provider catalog appearance/change/removal updates already-cached Prime Inference models without restart or another PI fetch, including hourly-gated and 304 paths. Concurrent refresh, invalidation and auth changes cannot resurrect superseded/foreign snapshots; failed joins retain a valid safe outcome. Prove at public catalog/registry boundary with offline fixtures.
<!-- AC:END -->
