---
id: PAPI-257
title: Support Gemini 4 model selection and mapped XHIGH thinking
status: In Design
assignee: []
created_date: '2026-12-09T17:12:00Z'
labels: []
milestone: m-9
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.8
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/821925f705ce9f20ac8a9d5a0ff1ec834d89d01c/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/bb1866db093c9156b264d334fc2b678585fc0144
documentation:
  - doc-5
  - docs/product-contract.md
type: feature
ordinal: 257000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream v0.10.8. Add Gemini 4 neon/hydrogen/carbon/argon catalog support and change the unconfigured Google default to neon, without changing a saved choice. XHIGH must require explicit compatible metadata; carbon/argon and unmapped Gemini 4 clamp to HIGH. Follow docs/product-contract.md; preserve public v0.9.8 extensibility, Python-first behavior, settings, credentials, sessions, Orca and Prime Claw. Intake only; no Pi defect reproduction or implementation is claimed.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/ai/src/providers/google-shared.ts:27-65 lacks XHIGH in type/mapping
- packages/coding-agent/src/core/model-resolver.ts:42-43 both Google and Vertex default to gemini-3.1-pro-preview
- packages/ai/scripts/generate-models.ts is the generated catalog authoring surface

Deduplication / scope boundary:
- PAPI-54 Done covers prior family-level metadata, not Gemini 4/XHIGH/default
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Offline catalog and model-selection fixtures expose all four Gemini 4 models with released limits and Google default neon; saved selections and Vertex default remain unchanged.
- [ ] #2 Captured neon/hydrogen requests emit XHIGH only through explicit mapping; carbon/argon/unmapped models never emit unsupported XHIGH; legacy budget models still work.
<!-- AC:END -->
