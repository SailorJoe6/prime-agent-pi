---
id: PAPI-245
title: Lead kernel restore notices with counts and environment reset facts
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/76d2ed876db63d777bd63c8b92ae0ddbdcfe1bec
documentation:
  - doc-5
  - docs/product-contract.md
type: bug
ordinal: 245000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Pi restored notice currently starts with variable names, omits cwd/env reset summary and only supplies details.restored. Upstream leads with counts/reset, structured facts, and warns not to repeat completed external actions when values failed restore. First stable upstream v0.10.8 (821925f705ce9f20ac8a9d5a0ff1ec834d89d01c); keep separate from earlier milestone tasks. Follow docs/product-contract.md; preserve public extensions, Python-first execution, existing settings/credentials/sessions and integrations. Intake only; no reproduction or test execution in this audit.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/coding-agent/src/core/agent-session.ts:8953-8977 _onIpythonStateRestored
- packages/coding-agent/src/core/kernel/state-snapshot.ts RestoreResult

Deduplication / scope boundary:
- PAPI-183 .2 bounded/current notices differs; no .8 widening
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Successful/partial/fresh restores lead with restored and failed counts plus cwd/env reset summary before variable details.
- [ ] #2 Details include restart/count/name/reset facts while preserving existing restored boolean.
- [ ] #3 Partial/fresh notices advise recreating only in-memory state and checking external state before repeating actions; saved namespace and snapshot semantics remain unchanged.
<!-- AC:END -->
