---
id: PAPI-262
title: Preserve real repeated input while deduplicating Kitty twins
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/88c3331804514a52121397673fbff93b5cdec6a3
documentation:
  - doc-5
  - docs/product-contract.md
type: spike
ordinal: 262000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream v0.10.8. Assess raw-sequence handling rather than copying crossterm internals. One CSI-u plus raw printable twin must not double-enter; genuine doubled characters, IME/dictation and repeats must survive. Follow docs/product-contract.md; preserve public v0.9.8 extensibility, Python-first behavior, settings, credentials, sessions, Orca and Prime Claw. Intake only; no Pi defect reproduction or implementation is claimed.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/tui/src/terminal.ts:219-257 StdinBuffer forwards raw completed sequences
- packages/tui/src/keys.ts is Kitty parser surface
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Feed raw doubled text, consecutive CSI-u, modified CSI-u, and adjacent CSI-u/raw twins through Pi terminal input; genuine characters remain and only the one known twin is removed.
- [ ] #2 Check multibyte and DEL, parse-error/intervening-event reset and later same-character controls with deterministic clock; record safe paths or finite repair scope.
<!-- AC:END -->
