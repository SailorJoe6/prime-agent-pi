---
id: PAPI-273
title: Keep copied terminal selections visible and content-tight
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/6d1a8dc892f3141694b33f25876be49a015f107f
documentation:
  - doc-5
  - docs/product-contract.md
type: feature
ordinal: 273000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream v0.10.8. Match released persistent highlight and copy behavior while preserving syntax/OSC styling and grapheme widths; double/triple click selects word/line with drag and auto-scroll. Strip common outer margin, not relative indentation. Follow docs/product-contract.md; preserve public v0.9.8 extensibility, Python-first behavior, settings, credentials, sessions, Orca and Prime Claw. Intake only; no Pi defect reproduction or implementation is claimed.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/tui/src/tui.ts:344-392 selection and auto-scroll state; :965-1010 mouse dispatch
- packages/tui/src/selection-metadata.ts existing table regions
- packages/tui/src/mouse.ts:1-57 SGR events
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Terminal fixture selections highlight only visible content preserving colors/modifiers/link markers and Unicode grapheme widths, leaving blank rows and padding unhighlighted; copy keeps relative indentation/interior blank rows.
- [ ] #2 Copied range remains visible with toast; Escape consumes dismissal, new click and non-scroll key clear, configured scrolling stays anchored; double/triple-click word/line drags use newly revealed transcript rows and interactive clicks reset click history.
<!-- AC:END -->
