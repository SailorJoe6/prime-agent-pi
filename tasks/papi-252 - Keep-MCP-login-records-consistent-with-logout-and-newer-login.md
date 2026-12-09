---
id: PAPI-252
title: Keep MCP login records consistent with logout and newer login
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
type: spike
ordinal: 252000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Upstream .8 holds auth/connection record ordering and checks current credential while committing a connected record; CLI logout removes its connection record. Trace Pi login/remove paths before claiming a race or equivalence. First stable upstream v0.10.8 (821925f705ce9f20ac8a9d5a0ff1ec834d89d01c); keep separate from earlier milestone tasks. Follow docs/product-contract.md; preserve public extensions, Python-first execution, existing settings/credentials/sessions and integrations. Intake only; no reproduction or test execution in this audit.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/coding-agent/src/core/mcp/mcp-manager.ts login/connection operations
- packages/coding-agent/src/core/mcp/connection-store.ts durable record writes
- packages/coding-agent/src/core/auth-storage.ts locked auth persistence

Deduplication / scope boundary:
- PAPI-188 refresh persistence is not login-record lifecycle
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A deferred successful login cannot recreate a connected record after logout/removal or overwrite a newer credential/record.
- [ ] #2 CLI logout removes intended MCP credential and connection record, preserving unrelated records; persistence failure is reported.
- [ ] #3 Catalog/list readback after restart agrees with final auth state without exposing secrets or changing auth file locations.
<!-- AC:END -->
