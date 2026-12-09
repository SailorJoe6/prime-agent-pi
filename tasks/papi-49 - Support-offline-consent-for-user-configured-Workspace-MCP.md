---
id: PAPI-49
title: Support offline consent for user-configured Workspace MCP
status: In Progress
assignee: []
created_date: '2026-11-22T22:19:00Z'
updated_date: '2026-12-09T06:17:00Z'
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
- [ ] #1 A mock configured Google client requests offline access/consent with its declared scopes.
- [ ] #2 A non-Google authorization URL has no Google-only parameters.
- [ ] #3 Setup retains environment-named secret handling and emits no secret in the browser URL.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Match released v0.10.3 for user-configured Google Workspace HTTP MCP. Use the existing configured-client and validated OAuth metadata flow; the smallest likely change is in `packages/ai/src/mcp/oauth.ts`, where the browser authorization URL is built. Use Google's validated issuer (`https://accounts.google.com`) as upstream does, not the server label or a hostname substring. Request `access_type=offline` and `prompt=consent` while retaining declared scopes and the existing authorization-code, PKCE, state, and callback flow. Leave non-Google requests unchanged.
2. Reuse Pi's existing `oauthClientId`, `oauthClientSecretEnvVar`, and `oauthScopes` configuration. Keep the resolved secret on the existing token-authentication path, never in the browser URL. Document the Pi settings shape using placeholders and explain that this is a user-configured server, not a bundled Drive or Sheets connector. No service account, live browser login, or real grant is needed.
3. Extend the existing OAuth/config tests with mocked metadata, captured authorization URLs, and dummy credentials. Prove the Google consent regression fails before the change, then verify the two Google parameters and exact declared scopes, a non-Google control without either parameter, and the environment-named secret reaching only the mocked token-authentication path. Run every changed test file directly and `npm run check`; no external OAuth traffic.
<!-- SECTION:PLAN:END -->
