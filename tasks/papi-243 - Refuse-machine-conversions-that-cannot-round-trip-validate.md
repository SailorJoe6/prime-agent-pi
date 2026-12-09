---
id: PAPI-243
title: Refuse machine conversions that cannot round-trip validate
status: In Design
assignee: []
created_date: '2026-12-09T17:11:00Z'
labels: []
milestone: m-9
dependencies:
  - PAPI-142
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.8
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/821925f705ce9f20ac8a9d5a0ff1ec834d89d01c/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/ae80b53a7c4e89df4a74361bf23a1a7a716d7bb6
documentation:
  - doc-5
  - docs/product-contract.md
type: bug
ordinal: 243000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Upstream adds one-member-join rejection, mixed plain/join target rejection, and validation of generated in-memory directory before writing any files. Pi shareable machine directory conversion is earlier unfinished scope, so make this an explicit later correction dependent on that baseline. First stable upstream v0.10.8 (821925f705ce9f20ac8a9d5a0ff1ec834d89d01c); keep separate from earlier milestone tasks. Follow docs/product-contract.md; preserve public extensions, Python-first execution, existing settings/credentials/sessions and integrations. Intake only; no reproduction or test execution in this audit.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/coding-agent/src/cli/factory-command.ts current list/import/export entry points
- prime-agent-runtime/src/rlm/factory_spec.py structural spec baseline

Deduplication / scope boundary:
- PAPI-142 .6 directory convert baseline; do not place .8 corrections in it
- PAPI-166 .6 shared validation differs
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Convert refuses fewer than two join members and a target reached by both plain and join edges with actionable diagnostics.
- [ ] #2 Generated directory passes the normal loader/graph validation before any output is written; invalid output leaves destination unchanged.
- [ ] #3 Valid join/plain/null transitions preserve behavior and typed outputs through conversion.
<!-- AC:END -->
