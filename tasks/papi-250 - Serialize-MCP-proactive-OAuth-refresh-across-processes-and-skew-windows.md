---
id: PAPI-250
title: Serialize MCP proactive OAuth refresh across processes and skew windows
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/850833aab152a3801d3b208ba53a3d1eca21710e
documentation:
  - doc-5
  - docs/product-contract.md
type: bug
ordinal: 250000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Pi host mcp.refresh uses getApiKey expiry while Python considers a token stale 30s early and rechecks the same skew after refresh. Upstream coordinates refresh-ahead under process/storage gates, reloads rotated credentials under lock, and permits a still-valid token when proactive refresh fails. First stable upstream v0.10.8 (821925f705ce9f20ac8a9d5a0ff1ec834d89d01c); keep separate from earlier milestone tasks. Follow docs/product-contract.md; preserve public extensions, Python-first execution, existing settings/credentials/sessions and integrations. Intake only; no reproduction or test execution in this audit.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/coding-agent/src/core/mcp/mcp-manager.ts:574-583 mcp.refresh only getApiKey
- prime-agent-runtime/src/rlm/mcp_base.py:143-178 skew applied again after refresh
- packages/coding-agent/src/core/auth-storage.ts:1064 refreshOAuthTokenWithLock
- packages/ai/src/mcp/oauth.ts token conversion/refresh

Deduplication / scope boundary:
- PAPI-188 .3 single-flight through commit baseline
- PAPI-228 .4 stalled refresh bounds
- PAPI-86 rejected-token recovery differs
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Two processes sharing a rotating refresh token perform no duplicate stale spend, including waiting for commit/reload and peer rotation to a still-short-lived grant.
- [ ] #2 A token inside the 30s skew triggers real refresh-ahead or safe still-unexpired fallback; newly minted short-lived tokens remain usable and actual expiry never serves stale access.
- [ ] #3 Concurrent logout/new login wins over in-flight fetch; preserve endpoint-bound credentials, failure bounds and existing storage locations.
<!-- AC:END -->
