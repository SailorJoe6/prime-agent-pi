---
id: PAPI-244
title: Recover expired HTTP MCP sessions without manual reload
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/6cab786a9f299a1873fe16692708e0c2592e0e90
documentation:
  - doc-5
  - docs/product-contract.md
type: bug
ordinal: 244000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Current runtime call uses cached generation and directly returns generation.call. Upstream detects session-bearing HTTP POST 404 expiry, discards generation, initializes session/tools and retries only once; ordinary tool errors must not cause replay. First stable upstream v0.10.8 (821925f705ce9f20ac8a9d5a0ff1ec834d89d01c); keep separate from earlier milestone tasks. Follow docs/product-contract.md; preserve public extensions, Python-first execution, existing settings/credentials/sessions and integrations. Intake only; no reproduction or test execution in this audit.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- prime-agent-runtime/src/rlm/mcp.py:460 _get_locked reuses unchanged nonclosed generation
- prime-agent-runtime/src/rlm/mcp.py:509-516 call has no expiry recovery

Deduplication / scope boundary:
- PAPI-228 .4 bounds stalled OAuth refresh, not MCP session expiry
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Expired HTTP MCP session triggers reinitialize, tool refresh and one retry, then succeeds without mcp.reload.
- [ ] #2 A second expiry closes the replacement and propagates failure; non-session 404, invalid params/method and normal tool errors are not retried.
- [ ] #3 Concurrent calls remain serialized per server; permissions/refreshed schemas, redirect credential safety and shutdown remain intact.
<!-- AC:END -->
