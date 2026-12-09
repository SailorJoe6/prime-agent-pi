---
id: PAPI-305
title: Record one board vote per session with live tallies
status: In Design
assignee: []
created_date: '2026-12-09T17:14:00Z'
labels: []
milestone: m-9
dependencies:
  - PAPI-303
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.8
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/821925f705ce9f20ac8a9d5a0ff1ec834d89d01c/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/dec12c62d48f5d5c9251fd69ff3e026b73a64c81
documentation:
  - doc-5
  - docs/product-contract.md
type: feature
ordinal: 305000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Extend the .8 shared board with vote/tally, retaining session identity through rename without treating votes as operator approval.

First stable v0.10.8. Follow docs/product-contract.md; preserve all public v0.9.8 extension/TUI APIs, Python callers, existing settings/credentials/sessions, Orca and Prime Claw. This is backlog intake only, not implementation or publication authority. Validate later with offline deterministic fixtures and explicit RED/GREEN evidence; no tests ran in this audit.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- prime-agent-runtime/src/rlm/__init__.py (board absent)
- packages/coding-agent/src/core/rlm-runtime.ts:host request framework
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Re-voting replaces the same session’s vote; tally exposes counts,total_voters,quorum_met,leader and ties without duplicate voters.
- [ ] #2 Voter cap 256 refuses new voters explicitly but permits existing-voter updates; retained proposal cap 1000 evicts least-recently-voted proposals.
- [ ] #3 Votes/tallies are tree-scoped, survive restart and concurrent writes, validate proposal/choice/quorum, and preserve unrelated posts/claims.
<!-- AC:END -->
