---
id: PAPI-270
title: Provide the opt-in RLM review evidence convention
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/16d550ae59c60824b58bb3791b1582818bb9f683
documentation:
  - doc-5
  - docs/product-contract.md
type: feature
ordinal: 270000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream v0.10.8. Bundle the released markdown-only rlm-review-evidence skill that separates loaded data, emitted evidence and programmatic scan scope, without injecting it into every prompt or creating execution authority. Follow docs/product-contract.md; preserve public v0.9.8 extensibility, Python-first behavior, settings, credentials, sessions, Orca and Prime Claw. Intake only; no Pi defect reproduction or implementation is claimed.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/coding-agent/skills currently has no rlm-review-evidence skill
- packages/coding-agent/src/core/skills.ts is existing skill discovery surface
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Installed skill discovery exposes opt-in review evidence guidance and deterministic example with source/version, total size, emitted ranges and exact scan predicate/count.
- [ ] #2 Ordinary non-review prompts gain no mandatory header; clipped/unseen rows and unknown totals cannot be described as fully reviewed; existing skill/Python APIs remain unchanged.
<!-- AC:END -->
