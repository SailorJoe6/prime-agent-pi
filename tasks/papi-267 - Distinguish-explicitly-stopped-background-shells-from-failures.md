---
id: PAPI-267
title: Distinguish explicitly stopped background shells from failures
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/98085f28fc3d8310757f0e00e6d5f818f7c61651
documentation:
  - doc-5
  - docs/product-contract.md
type: feature
ordinal: 267000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream v0.10.8. Carry confirmed explicit kill provenance from runtime through completion notices and neutral UI outcome, preserving raw exit status; natural nonzero and external kills remain failures. Follow docs/product-contract.md; preserve public v0.9.8 extensibility, Python-first behavior, settings, credentials, sessions, Orca and Prime Claw. Intake only; no Pi defect reproduction or implementation is claimed.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- prime-agent-runtime/src/rlm/bash.py:417-444 kill sends signals without stopped provenance; :728-757 completion route
- packages/coding-agent/src/core/agent-session.ts background completion message route

Deduplication / scope boundary:
- PAPI-187 In Design signal exit translation is distinct .2 outcome
- PAPI-24/25 Done shell lifecycle are foundations
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Process-boundary offline fixtures distinguish natural exit 1, external signal and confirmed handle.kill across ordinary and persistent jobs; a late kill or ignored/nonterminating signal never relabels completed work.
- [ ] #2 Completion records retain raw exit code plus truthful stopped provenance; UI renders stopped neutrally, failed as error, and exit zero as success; cancellation and legacy result shape remain supported.
<!-- AC:END -->
