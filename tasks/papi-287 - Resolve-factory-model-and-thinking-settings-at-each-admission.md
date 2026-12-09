---
id: PAPI-287
title: Resolve factory model and thinking settings at each admission
status: In Design
assignee: []
created_date: '2026-12-09T17:13:00Z'
labels: []
milestone: m-9
dependencies:
  - PAPI-142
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
ordinal: 287000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream v0.10.8. Re-read machine.toml/MACHINE.md or harness role/subagent settings for each state admission without restarting an active run; maintain generation guards so stopped/resumed runs cannot launch stale work. Follow docs/product-contract.md; preserve public v0.9.8 extensibility, Python-first behavior, settings, credentials, sessions, Orca and Prime Claw. Intake only; no Pi defect reproduction or implementation is claimed.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- prime-agent-runtime/src/rlm/factory.py:556-568 subagent resolution and :957-972 spawn settings
- prime-agent-runtime/src/rlm/machine_library.py
- prime-agent-runtime/src/rlm/factory_spec.py

Deduplication / scope boundary:
- PAPI-142 In Design typed directory foundation, not .8 live admission resolution
- PAPI-12 Done inert definitions
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Change selected role/model/thinking between gated admissions of one run; next child uses current definition, existing child retains original settings and no state is relaunched.
- [ ] #2 Directory/Markdown/harness definitions use the same compiler/resolver semantics; missing/invalid definition fails admission clearly; stop/resume generation race cannot spawn a stale child or silently change provider outside authorized selection.
<!-- AC:END -->
