---
id: PAPI-49
title: Support offline consent for user-configured Workspace MCP
status: Done
assignee: []
created_date: '2026-11-22T22:19:00Z'
updated_date: '2026-12-09T06:29:00Z'
labels: []
milestone: m-3
dependencies: []
references:
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/efb25e2be62507f8a13a157545d031da213abac9/docs/google-workspace-mcp.md
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/6cd28f90e2391441850485c94b3ff099f579ef7a/packages/ai/src/mcp/oauth.ts
documentation:
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/dfba53a40c277c8341930024b014ffbdaf7e1e68/docs/upstream-feature-inventory.md#adapter-and-mcp-findings
type: feature
ordinal: 49000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
v0.10.3 Workspace guide; authorization request parameters and user configuration. These are configured servers, not ready-made Drive/Sheets connectors. No service account, browser login or real grant needed.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A mock configured Google client requests offline access/consent with its declared scopes.
- [x] #2 A non-Google authorization URL has no Google-only parameters.
- [x] #3 Setup retains environment-named secret handling and emits no secret in the browser URL.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Match released v0.10.3 for user-configured Google Workspace HTTP MCP. Use the existing configured-client and validated OAuth metadata flow; the smallest likely change is in `packages/ai/src/mcp/oauth.ts`, where the browser authorization URL is built. Use Google's validated issuer (`https://accounts.google.com`) as upstream does, not the server label or a hostname substring. Request `access_type=offline` and `prompt=consent` while retaining declared scopes and the existing authorization-code, PKCE, state, and callback flow. Leave non-Google requests unchanged.
2. Reuse Pi's existing `oauthClientId`, `oauthClientSecretEnvVar`, and `oauthScopes` configuration. Keep the resolved secret on the existing token-authentication path, never in the browser URL. Document the Pi settings shape using placeholders and explain that this is a user-configured server, not a bundled Drive or Sheets connector. No service account, live browser login, or real grant is needed.
3. Extend the existing OAuth/config tests with mocked metadata, captured authorization URLs, and dummy credentials. Prove the Google consent regression fails before the change, then verify the two Google parameters and exact declared scopes, a non-Google control without either parameter, and the environment-named secret reaching only the mocked token-authentication path. Run every changed test file directly and `npm run check`; no external OAuth traffic.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Source-only integration verified on canonical main `cff1ce363051418dec139d5e8f5e2b7d06684f69`. The `Legacy-Publication: skip` commit preserves independently reviewed tree `62049915b23e7d13fc21c60a50a61dffb308e8ea` from `c470bcd3f5d88fc125c00ca746f8d235fe961e1a`. Astra review found no material issues and traced `/mcp login` through global settings to the authorization and token paths. Only the exact validated Google issuer gets `access_type=offline` and `prompt=consent`, matching upstream v0.10.3. Declared scopes take precedence. The setup guide uses the supported settings and an environment variable name; the secret stays out of the browser URL and is used for token authentication.

The mocked Google case reproduced the missing offline parameter on unchanged code; the non-Google control passed. Full offline runs passed: configured provider identity 13/13 and MCP OAuth 47/47, plus `npm run check`. The reviewer inspected the exact code, mocks, guide, and task evidence without rerunning tests. No live Google login, real grant, token refresh, release, activation, or worktree cleanup was performed.
<!-- SECTION:NOTES:END -->
