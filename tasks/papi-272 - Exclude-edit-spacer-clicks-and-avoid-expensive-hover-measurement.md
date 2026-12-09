---
id: PAPI-272
title: Exclude edit spacer clicks and avoid expensive hover measurement
status: In Design
assignee: []
created_date: '2026-12-09T17:13:00Z'
labels: []
milestone: m-9
dependencies:
  - PAPI-158
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.8
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/821925f705ce9f20ac8a9d5a0ff1ec834d89d01c/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/5efc589ffbd7b0017685b657059c321b304a5500
documentation:
  - doc-5
  - docs/product-contract.md
type: spike
ordinal: 272000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream v0.10.8. Check the .8-specific blank spacer hit target and hover performance separately from .6 independent diff-toggle feature. Cache geometry using Pi rendering boundaries only if the supported path needs it. Follow docs/product-contract.md; preserve public v0.9.8 extensibility, Python-first behavior, settings, credentials, sessions, Orca and Prime Claw. Intake only; no Pi defect reproduction or implementation is claimed.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/coding-agent/src/modes/interactive/components/ipython-cell.ts:739-779 renders spacer/summary/diff rows
- packages/tui/src/tui.ts mouse routing

Deduplication / scope boundary:
- PAPI-158 In Design is earlier independent diff toggle; retain it unchanged
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Clicking spacer above edit summary does not toggle; summary/diff region toggles only originating card while preserving code/output expansion.
- [ ] #2 Pointer hover over a composed card uses cached or otherwise constant-cost layout data rather than re-rendering/measuring full diff; resize/recomposition refreshes hit bounds.
<!-- AC:END -->
