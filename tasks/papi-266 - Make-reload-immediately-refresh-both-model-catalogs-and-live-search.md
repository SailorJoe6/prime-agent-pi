---
id: PAPI-266
title: Make reload immediately refresh both model catalogs and live search
status: In Design
assignee: []
created_date: '2026-12-09T17:12:00Z'
labels: []
milestone: m-9
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.8
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/821925f705ce9f20ac8a9d5a0ff1ec834d89d01c/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/58886c75c89eea5dd5f46e05b8474253c70a2a15
documentation:
  - doc-5
  - docs/product-contract.md
type: feature
ordinal: 266000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream v0.10.8. Explicit /reload must bypass TTL for provider and account-scoped Prime catalogs, await refresh and update live picker and rlm.find_models without session/kernel restart. Keep last-good state on network failure, but clear revoked account-scoped cache with accurate warning. Follow docs/product-contract.md; preserve public v0.9.8 extensibility, Python-first behavior, settings, credentials, sessions, Orca and Prime Claw. Intake only; no Pi defect reproduction or implementation is claimed.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/coding-agent/src/core/model-registry.ts:823-865 refresh returns before provider work completes; :1151-1154 catalog refresh is not forced
- packages/coding-agent/src/core/agent-session.ts:11509-11521 reload settings/auth/resources

Deduplication / scope boundary:
- PAPI-43 In Design ordinary grant refresh is separate .4 outcome
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A controlled catalog server changes both catalogs while TTL is fresh; after /reload completes, picker and find_models see new rows in the same session.
- [ ] #2 Offline refresh retains last-good rows with nonfatal warning; auth revocation clears private cache rather than falsely claiming cached rows were kept; unchanged snapshots do not announce false catalog change.
<!-- AC:END -->
