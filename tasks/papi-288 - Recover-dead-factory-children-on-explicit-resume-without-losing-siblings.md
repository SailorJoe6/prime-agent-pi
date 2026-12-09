---
id: PAPI-288
title: Recover dead factory children on explicit resume without losing siblings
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/7b1879760f3300f4a2074ccfe1495596afb6c6f4
documentation:
  - doc-5
  - docs/product-contract.md
type: spike
ordinal: 288000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream v0.10.8. Assess dead/unverified child retirement on resume plus missing-target collection isolation. Do not keep looping unverified pause, lose accepted outputs of done foreach siblings, or admit replacement before old ownership is retired. Follow docs/product-contract.md; preserve public v0.9.8 extensibility, Python-first behavior, settings, credentials, sessions, Orca and Prime Claw. Intake only; no Pi defect reproduction or implementation is claimed.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- prime-agent-runtime/src/rlm/factory.py:761-765 exact-child collect and :1009-1045 settlement
- prime-agent-runtime/src/rlm/factory.py:675-683 paused resume

Deduplication / scope boundary:
- PAPI-63 Done baseline failed-entry recovery
- PAPI-144 In Design .6 all-foreach outputs and idle checks; .8 dead resume/missing-target resilience remains separate
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Gated factory fixture loses one child, preserves done sibling session/output and resumes only unfinished entries after confirmed retirement; still-busy child is not treated as idle, and already-terminal entries do not reopen.
- [ ] #2 Missing child collection becomes per-target error while live siblings collect; refused delete preserves ownership and pauses visibly; failure during resumed capture/repair re-pauses instead of spinning or double-completing.
<!-- AC:END -->
