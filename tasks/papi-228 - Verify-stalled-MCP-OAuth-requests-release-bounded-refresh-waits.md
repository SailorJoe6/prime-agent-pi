---
id: PAPI-228
title: Verify stalled MCP OAuth requests release bounded refresh waits
status: In Design
assignee: []
created_date: '2026-12-07T17:28:00Z'
labels: []
milestone: m-4
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.4
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/8980e66f2f07762d62a6c1d73b347a4cac5275cc/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/5d30e75821dcb36b2e91d4586b74a2012592543f
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/ai/src/mcp/oauth.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/auth-storage.ts
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 228000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable v0.10.4. Outcome: An unresponsive MCP authorization server cannot indefinitely hold login/token refresh or other processes waiting on the refresh. Pi analogue at e5c4410a5555fec75e1410d86511af48abe0cbdc: packages/ai/src/mcp/oauth.ts, packages/coding-agent/src/core/auth-storage.ts. Evidence limit: Pi declares 10-second discovery and 15-second request bounds rather than upstream eight seconds; source-bound fetch helpers suggest an existing adaptation, but whole body/refresh-lock release is not fully traced. Read-only intake; no reproduction/test execution or confirmed Pi defect is claimed. Preserve documented extensibility, Python callers, state, selected provider/account and existing live task ownership.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 An unresponsive MCP authorization server cannot indefinitely hold login/token refresh or other processes waiting on the refresh.
- [ ] #2 Event-controlled unresponsive response/body and shared-refresh cases prove failure bounds and lock release with actionable errors; document the supported Pi latency difference without silently forcing exact Rust constants.
- [ ] #3 Record exact source/fixture evidence and classify already safe, architecture-specific N/A, or demonstrated defect with finite separately reviewable repair scope; do not implement based on source resemblance alone.
<!-- AC:END -->
