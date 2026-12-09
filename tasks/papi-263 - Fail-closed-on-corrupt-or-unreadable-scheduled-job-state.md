---
id: PAPI-263
title: Fail closed on corrupt or unreadable scheduled job state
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/148670d1b8185a9fb78fa47bf00c57293e3117d2
documentation:
  - doc-5
  - docs/product-contract.md
type: bug
ordinal: 263000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream v0.10.8. Preserve cron/heartbeat/quota wake ownership when job state cannot be read, is not an object or contains invalid job/dispatch records. Missing files alone may mean empty. Avoid hot scheduler loops and duplicate quota wake reconstruction. Follow docs/product-contract.md; preserve public v0.9.8 extensibility, Python-first behavior, settings, credentials, sessions, Orca and Prime Claw. Intake only; no Pi defect reproduction or implementation is claimed.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/coding-agent/src/core/cron-jobs.ts:790-804 cached reads, :1627-1632 stat catches all errors as absent, :1668-1676 filters invalid records to empty arrays
- packages/coding-agent/src/core/cron-jobs.ts mutators share readState/readJobsState
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Disposable corrupt JSON, nonobject, invalid-record and permission/I/O fixtures cannot overwrite or partially drop scheduled job state through mutation, recovery or heartbeat APIs; errors are actionable.
- [ ] #2 Scheduler dispatch and quota recovery fail closed without creating duplicate work; recovery after repair is event-driven with bounded error backoff and stop/mutation wakeups remain responsive.
<!-- AC:END -->
