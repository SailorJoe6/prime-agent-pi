---
id: PAPI-308
title: Retain invocation telemetry opt-out through durable create and roster refresh
status: In Design
assignee: []
created_date: '2026-12-09T17:14:00Z'
labels: []
milestone: m-9
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.8
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/821925f705ce9f20ac8a9d5a0ff1ec834d89d01c/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/651c729a5ca75d3a8e774b27d636251b70c62a54
documentation:
  - doc-5
  - docs/product-contract.md
type: spike
ordinal: 308000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Upstream .8 retains env-enforced opt-out even when the wire flag is absent, backfills old durable create for update rosters, and stamps resident summary snapshots/deltas. Pi already stores telemetryDisabled in config/worker descriptors; those source paths do not prove all added lifecycle cases. Keep existing .4 create and .6 reattach scopes unchanged.

First stable v0.10.8. Follow docs/product-contract.md; preserve all public v0.9.8 extension/TUI APIs, Python callers, existing settings/credentials/sessions, Orca and Prime Claw. This is backlog intake only, not implementation or publication authority. Validate later with offline deterministic fixtures and explicit RED/GREEN evidence; no tests ran in this audit.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/coding-agent/src/core/agent-session-config.ts:58,99,118
- packages/coding-agent/src/modes/daemon/daemon-worker-protocol.ts:162-187
- packages/coding-agent/src/modes/daemon/daemon-supervisor.ts:3711,5619,5790
- packages/coding-agent/src/modes/daemon/daemon-mode.ts:2789

Deduplication / scope boundary:
- PAPI-212 .4 created-root opt-out
- PAPI-138 .6 reattach opt-out
- PAPI-50 Done effective CLI settings
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Daemon environment PI_OFFLINE/DO_NOT_TRACK/PRIME_AGENT_TELEMETRY opt-out survives create with no explicit flag, durable restart/update roster and live roster pull/delta.
- [ ] #2 An older descriptor with telemetryDisabled true but missing saved create flag backfills the update-create payload; attach guard remains fail-closed.
- [ ] #3 Settings-only telemetry preference remains dynamic and enabled sessions do not acquire a sticky disabled flag; verify using synthetic local telemetry capture and record any actual defect.
<!-- AC:END -->
