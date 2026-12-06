---
id: PAPI-48
title: Honor a registered fixed callback for a configured MCP connector
status: Ready for Merge
assignee: []
created_date: '2026-11-22T22:19:00Z'
updated_date: '2026-12-06T06:32:00Z'
labels: []
milestone: m-1
dependencies: []
references:
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/8aac8692456c00c01d4e53e60e6d3347a3506559/crates/pa-core/src/mcp/catalog_schema.rs
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/6cd28f90e2391441850485c94b3ff099f579ef7a/packages/ai/src/mcp/oauth.ts
documentation:
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/dfba53a40c277c8341930024b014ffbdaf7e1e68/docs/upstream-feature-inventory.md#adapter-and-mcp-findings
  - docs/mcp-fixed-oauth-callback.md
modified_files:
  - packages/ai/src/mcp/oauth.ts
  - packages/ai/test/mcp-oauth.test.ts
  - packages/coding-agent/src/core/settings-manager.ts
  - packages/coding-agent/src/core/mcp/service-catalog.ts
  - packages/coding-agent/test/mcp-provider-identity.test.ts
  - docs/mcp-fixed-oauth-callback.md
  - packages/ai/.changes/papi-48-fixed-mcp-oauth-callback.md
  - packages/coding-agent/.changes/papi-48-fixed-mcp-oauth-callback.md
type: feature
ordinal: 48000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
v0.10.1 Slack catalog entry/c3f4ac87b; MCP registration inputs and OAuth request generation. No real callback bind or login. The generic flow gap is confirmed; any claim that Slack was absent from the shipped catalog needs the actual Pi archive/registration metadata first.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A Slack-shaped fixture yields exactly its registered redirect URI.
- [x] #2 A simulated busy registered port reports a conflict rather than selecting another.
- [x] #3 An ordinary dynamic-port connector keeps its existing path.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Trace the configured pre-registered MCP client through configuration parsing and the provider factory into OAuth login. Carry an optional registered loopback redirect through that supported path. Retain the configured URI verbatim for OAuth requests; use only its local port and route for callback handling. Reject unsupported fixed configurations rather than falling back silently. Do not change catalog contents or claim shipped Slack coverage.
2. In fixed mode attempt only the registered port and report a clear port conflict if occupied. Use the same exact redirect in authorization and code exchange. Preserve loopback-only listening, state and PKCE checks, cleanup, and the existing dynamic-port and registration behavior when no fixed redirect is configured.
3. Add deterministic regressions in the existing MCP suites. Drive a Slack-shaped configured fixture through the supported mapping and OAuth request path; assert the exact decoded redirect in both requests. Simulate an occupied fixed port and assert a conflict with no alternate attempt. Run the ordinary dynamic path as a control, including its existing next-port behavior. Stub transport and bind; no live callback bind, credentials, or login. Confirm the regressions fail when the fixed redirect or fixed-port restriction is removed. Run affected suites and repository checks, and document the supported configuration and its limits.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Implemented exact OAuth redirect forwarding and one-port loopback listening for pre-registered clients. Offline engine suite passed (47 tests); fixed success and busy conflict use simulated binds, and the dynamic registration control advances to the next port. Host-level proof and repository checks are in progress.

Verified the Slack-shaped http://localhost:3118/callback from upstream c3f4ac87b is sent unchanged through SettingsManager and the real provider in both OAuth requests. Engine tests verify custom route, callback cleanup, simulated EADDRINUSE with one bind, invalid fixed-config rejection and dynamic DCR next-port fallback. Mutation checks failed as expected when redirect forwarding was removed or fixed-mode fallback was restored. npm run check passed; targeted Vitest: AI OAuth 47 (also shuffled seeds 48 and 3118), coding-agent identity 5 and service catalog 52 after generating ignored catalog assets. No live callback bind, login, or catalog content changes.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Configured, pre-registered HTTP MCP clients can opt in to an exact loopback redirect with oauthRedirectUri. A busy fixed port is reported without fallback. Omitting the setting keeps normal registration and dynamic callback selection. Offline acceptance coverage only.
<!-- SECTION:FINAL_SUMMARY:END -->
