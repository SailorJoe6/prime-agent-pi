---
id: PAPI-286
title: Resume stopped factory runs from durable completed progress
status: In Design
assignee: []
created_date: '2026-12-09T17:13:00Z'
labels: []
milestone: m-9
dependencies:
  - PAPI-145
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.8
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/821925f705ce9f20ac8a9d5a0ff1ec834d89d01c/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/7b1879760f3300f4a2074ccfe1495596afb6c6f4
documentation:
  - doc-5
  - docs/product-contract.md
type: feature
ordinal: 286000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream v0.10.8. Add stopped-run checkpoint/resume preserving completed outputs, not just live-run boot rearm. Refuse already-terminal-before-stop runs; preserve checkpoint until replacement live snapshot is durable; bound retained records and exclude stopped time from budget. Follow docs/product-contract.md; preserve public v0.9.8 extensibility, Python-first behavior, settings, credentials, sessions, Orca and Prime Claw. Intake only; no Pi defect reproduction or implementation is claimed.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- prime-agent-runtime/src/rlm/factory.py:675-683 resume only accepts paused; :724-747 stop settlement has no durable checkpoint
- prime-agent-runtime/src/rlm/factory.py _Run registry is kernel local

Deduplication / scope boundary:
- PAPI-145 In Design .6 live registry/retirement is foundation, not .8 stopped checkpoints
- PAPI-13 Done explicitly excludes kernel-handle restart promise
- PAPI-171 In Design .6 lifecycle corrections stay separate
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Stop mid-run after one accepted state, restart kernel, explicitly resume same run and verify completed state/output not rerun while unfinished work resumes under same identity.
- [ ] #2 Failed checkpoint/live write retains recovery evidence and reports fault; terminal done/failed runs cannot be reopened; two runs remain isolated and legacy records load safely.
<!-- AC:END -->
