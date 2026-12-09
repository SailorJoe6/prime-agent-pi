---
id: PAPI-309
title: Bind foreach JSON outputs as ordered per-instance lists
status: In Design
assignee: []
created_date: '2026-12-09T17:14:00Z'
labels: []
milestone: m-9
dependencies:
  - PAPI-144
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.8
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/821925f705ce9f20ac8a9d5a0ff1ec834d89d01c/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/d492b22a33b15c023c6b118879753137a1eaf9a9
documentation:
  - doc-5
  - docs/product-contract.md
type: bug
ordinal: 309000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Pi joins all entry.answers and runs one _capture_outputs over that combined string. Upstream .8 parses each foreach instance separately, binds list in instance order (including zero/one) and retries only instances whose own JSON capture failed. Earlier PAPI-144 missing-output recovery does not cover this representation change.

First stable v0.10.8. Follow docs/product-contract.md; preserve all public v0.9.8 extension/TUI APIs, Python callers, existing settings/credentials/sessions, Orca and Prime Claw. This is backlog intake only, not implementation or publication authority. Validate later with offline deterministic fixtures and explicit RED/GREEN evidence; no tests ran in this audit.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- prime-agent-runtime/src/rlm/factory.py:300-322 _capture_outputs; 826-845 settle; foreach expansion

Deduplication / scope boundary:
- PAPI-65 Done .3 scalar typed outputs
- PAPI-143 .6 emit contracts
- PAPI-144 .6 omitted-instance retries
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Foreach JSON output for zero/one/multiple inputs is respectively []/[value]/[values in instance order], independent of completion order; downstream binding receives that list.
- [ ] #2 Each malformed/missing/truncated instance identifies its capture failure and only failed instances retry; successful siblings’ accepted results remain.
- [ ] #3 Text output retains joined text and non-foreach JSON output retains scalar/object behavior; legacy callers and machine formats remain supported.
<!-- AC:END -->
