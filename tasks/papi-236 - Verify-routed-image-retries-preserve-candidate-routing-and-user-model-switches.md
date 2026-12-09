---
id: PAPI-236
title: Verify routed-image retries preserve candidate routing and user model switches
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/0f020d7b6b616f39a5bdbbe60bfb5323f0c055f8
documentation:
  - doc-5
  - docs/product-contract.md
type: spike
ordinal: 236000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Upstream fixes routed-image failover repeatedly reinstalling the failed target and restoring stale user selection. Pi already snapshots routedOverride and clears failover on explicit model changes, but exact raced provider request order remains unproven. First stable upstream v0.10.8 (821925f705ce9f20ac8a9d5a0ff1ec834d89d01c); keep separate from earlier milestone tasks. Follow docs/product-contract.md; preserve public extensions, Python-first execution, existing settings/credentials/sessions and integrations. Intake only; no reproduction or test execution in this audit.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/coding-agent/src/core/agent-session.ts:1706-1715 failover/snapshot state
- packages/coding-agent/src/core/agent-session.ts:2878 effective _runModel
- packages/coding-agent/src/core/agent-session.ts:8655-8660 explicit switch clears failover
- packages/coding-agent/src/core/agent-session.ts:14922-14935 conditional restore

Deduplication / scope boundary:
- PAPI-6 Done explicitly preserves image compatibility and mid-turn selection; .8 race/request-order verification remains separate
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 On an image override, permitted image-capable same-model backup actually receives retry; failed served routes are not selected again as zero-delay backups.
- [ ] #2 User model/thinking/tier change during hold or failover survives successful/error/abort settlement and controls next turn; stale candidates for a different model cannot hijack it.
- [ ] #3 Preserve Pi explicit failover opt-in and legacy backup precedence; no provider/account fallback from credentials alone.
<!-- AC:END -->
