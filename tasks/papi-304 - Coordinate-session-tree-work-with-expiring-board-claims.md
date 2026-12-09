---
id: PAPI-304
title: Coordinate session-tree work with expiring board claims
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
ordinal: 304000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Extend the .8 shared board foundation with atomic claims and owner-only release across processes. This is coordination data, never product/merge authority.

First stable v0.10.8. Follow docs/product-contract.md; preserve all public v0.9.8 extension/TUI APIs, Python callers, existing settings/credentials/sessions, Orca and Prime Claw. This is backlog intake only, not implementation or publication authority. Validate later with offline deterministic fixtures and explicit RED/GREEN evidence; no tests ran in this audit.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- prime-agent-runtime/src/rlm/__init__.py (board absent)
- packages/coding-agent/src/core/rlm-runtime.ts:host request framework
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Concurrent claims on one free key have exactly one owner; another session receives acquired=false and current claim.
- [ ] #2 Owner renewals extend the lease; expired leases can be acquired by another session; only the live owner releases; fake-clock fixtures prove expiry.
- [ ] #3 Positive bounded ttl_s converts to at least 1ms, invalid input cannot mutate state, and crash/restart cannot lose mutual exclusion or corrupt prior board posts.
<!-- AC:END -->
