---
id: PAPI-251
title: Restore truthful connected MCP status after daemon restart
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
ordinal: 251000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Pi service-catalog marks usable endpoint-bound OAuth grants Pending without a connected record or with stale error-free pending record. Upstream surfaces Connected when no active login or verification error, and refreshes store/auth before listing. First stable upstream v0.10.8 (821925f705ce9f20ac8a9d5a0ff1ec834d89d01c); keep separate from earlier milestone tasks. Follow docs/product-contract.md; preserve public extensions, Python-first execution, existing settings/credentials/sessions and integrations. Intake only; no reproduction or test execution in this audit.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/coding-agent/src/core/mcp/service-catalog.ts:842-895 current pending logic
- packages/coding-agent/src/core/mcp/mcp-manager.ts host list_connections/catalog paths

Deduplication / scope boundary:
- PAPI-78 initial Slack discovery and PAPI-121 MCP guidance are distinct
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Usable endpoint-bound OAuth grant with no record or stale error-free pending record lists connected after manager/daemon restart.
- [ ] #2 Active login attempt, verification error, cross-endpoint/unbound grant and expired-without-refresh remain fail-closed with truthful status.
- [ ] #3 Listing reflects latest durable auth/records and does not require relogin or start tools as a side effect.
<!-- AC:END -->
