---
id: PAPI-276
title: Inherit omitted builtin model limits and merge compatibility overrides
status: In Design
assignee: []
created_date: '2026-12-09T17:13:00Z'
labels: []
milestone: m-9
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.8
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/821925f705ce9f20ac8a9d5a0ff1ec834d89d01c/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/e9daf7b1b0d17c26e3fcc9626038de9c9c4c9b94
documentation:
  - doc-5
  - docs/product-contract.md
type: bug
ordinal: 276000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream v0.10.8. Partial models.json stubs should inherit matching builtin contextWindow/maxTokens/thinkingLevelMap/compat; per-model compat overlays provider compat and preserves unspecified nested flags. Preserve standalone defaults and explicit values. Follow docs/product-contract.md; preserve public v0.9.8 extensibility, Python-first behavior, settings, credentials, sessions, Orca and Prime Claw. Intake only; no Pi defect reproduction or implementation is claimed. Pi already merges provider/model compat at model-registry.ts:749 and preserves base compat in mergeCompat at :309-333; retain those as safe controls, not a newly claimed defect. Missing builtin limit/map inheritance remains the concrete delta.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/coding-agent/src/core/model-registry.ts:309-351 mergeCompat/apply override, :752-764 custom models use hard defaults and modelDef thinking map
- packages/coding-agent/src/core/model-registry.ts:652 provider compat source
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Offline builtin-stub fixtures retain omitted limits/maps/compat while explicit overrides win; unknown custom models retain documented defaults.
- [ ] #2 Provider compat plus model compat merges without dropping unrelated/nested routing keys; omission does not clear builtin compatibility; existing settings and custom provider state remain readable.
<!-- AC:END -->
