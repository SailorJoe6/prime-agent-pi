---
id: PAPI-232
title: Verify Windows terminal markers cannot break Esc and Ctrl+U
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/60f282e903ec1ec45864f7b104fcb80a2c01e60c
documentation:
  - doc-5
  - docs/product-contract.md
type: spike
ordinal: 232000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Upstream gates Kitty on Unix because its Windows console reader does not decode Kitty. Pi instead parses byte sequences through StdinBuffer and enables Windows VT input. Do not mechanically copy a Unix-only guard; verify Pi supported Windows Bash routes. First stable upstream v0.10.8 (821925f705ce9f20ac8a9d5a0ff1ec834d89d01c); keep separate from earlier milestone tasks. Follow docs/product-contract.md; preserve public extensions, Python-first execution, existing settings/credentials/sessions and integrations. Intake only; no reproduction or test execution in this audit.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/tui/src/terminal.ts:212-244 enables Windows VT, queries Kitty and parses protocol response through StdinBuffer
- packages/tui/src/keys.ts byte-sequence decoder

Deduplication / scope boundary:
- PAPI-206 covers Windows multiline paste, not protocol capability
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 With Windows and Ghostty/Kitty markers, Esc and configurable clear-line key retain ordinary meaning on supported input paths.
- [ ] #2 Capture protocol enablement and key decoding together; prove either supported Kitty decoding or graceful non-Kitty fallback.
- [ ] #3 Retain Unix Kitty behavior and public configurable keybindings.
<!-- AC:END -->
