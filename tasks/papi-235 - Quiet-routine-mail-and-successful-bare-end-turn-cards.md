---
id: PAPI-235
title: Quiet routine mail and successful bare end-turn cards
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/7291e975c137680a724ea8576ac77a3bfccd42e4
documentation:
  - doc-5
  - docs/product-contract.md
type: feature
ordinal: 235000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Upstream no longer renders received agent/inbox notices, sent receipts or bare successful rlm.end_turn cards. Explicit inbox reads remain visible, failures/aborts remain visible and hidden cards consume no geometry. Pi currently renders sent receipts. This later .8 UI outcome supersedes parts of earlier .6 presentation but must not rewrite earlier parity scope. First stable upstream v0.10.8 (821925f705ce9f20ac8a9d5a0ff1ec834d89d01c); keep separate from earlier milestone tasks. Follow docs/product-contract.md; preserve public extensions, Python-first execution, existing settings/credentials/sessions and integrations. Intake only; no reproduction or test execution in this audit.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/coding-agent/src/modes/interactive/components/ipython-cell.ts:417-419,726 renders sent-message summaries
- packages/coding-agent/src/modes/interactive/interactive-mode.ts:6365 receives receipt events
- packages/coding-agent/src/core/tools/ipython.ts end-turn details

Deduplication / scope boundary:
- PAPI-112 In Design .6 attributed inbox rows; do not widen/rewrite it
- PAPI-28 Done end-turn semantics are preserved, not reopened
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Routine received mail/notices and sent receipts add no transcript rows at any detail level while delivery, wakes and durable log remain intact.
- [ ] #2 Successful bare rlm.end_turn (optional await/comments/semicolon) has no card or spacer; failed/aborted calls stay visible; multi-statement cells are not hidden.
- [ ] #3 Explicit inbox-read output, ordinary user messages, rich output and extension custom renderers remain usable; adjacent/top-of-chat spacing and click geometry ignore hidden cards.
<!-- AC:END -->
