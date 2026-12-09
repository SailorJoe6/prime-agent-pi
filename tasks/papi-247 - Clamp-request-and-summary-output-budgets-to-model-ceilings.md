---
id: PAPI-247
title: Clamp request and summary output budgets to model ceilings
status: In Design
assignee: []
created_date: '2026-12-09T17:11:00Z'
labels: []
milestone: m-9
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.8
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/821925f705ce9f20ac8a9d5a0ff1ec834d89d01c/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/41250e08c8ae8e9d5254f514932d4e3d41198647
documentation:
  - doc-5
  - docs/product-contract.md
type: bug
ordinal: 247000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Pi stream facade forwards maxTokens unchanged and buildBaseOptions preserves explicit values. Upstream .8 lowers excessive requested budgets to declared model maximum, including summaries; do not undo PAPI-77 explicit model metadata fidelity. First stable upstream v0.10.8 (821925f705ce9f20ac8a9d5a0ff1ec834d89d01c); keep separate from earlier milestone tasks. Follow docs/product-contract.md; preserve public extensions, Python-first execution, existing settings/credentials/sessions and integrations. Intake only; no reproduction or test execution in this audit.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/ai/src/stream.ts stream/streamSimple forward options
- packages/ai/src/providers/simple-options.ts:6 explicit maxTokens precedence
- packages/coding-agent/src/core/compaction/compaction.ts:568,975 reserve-derived budgets
- packages/coding-agent/src/core/compaction/branch-summarization.ts:344 fixed summary budget

Deduplication / scope boundary:
- PAPI-77 Done explicit model limits must remain
- PAPI-16/69 summary content differs
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Requests and history/turn-prefix/branch summary captures never exceed positive effective model maxTokens.
- [ ] #2 Lower budgets are never raised and maxTokens=0 unknown ceiling preserves request; retain supported context-window behavior without guessing provider limits.
- [ ] #3 Configured model overrides still define the actual ceiling and per-request precedence below it; regression includes 8192-output model with larger reserve-derived summary budget.
<!-- AC:END -->
