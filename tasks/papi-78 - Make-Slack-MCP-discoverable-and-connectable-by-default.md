---
id: PAPI-78
title: Make Slack MCP discoverable and connectable by default
status: In Progress
assignee: []
created_date: '2026-12-06T19:07:00Z'
updated_date: '2026-12-06T22:38:00Z'
labels: []
milestone: m-1
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/pull/3660
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/c3f4ac87bff4816ab9c7084a4e4ec122d6fb5f17
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent-catalog/tree/39386892056a676feb7cff071807abb72cbb4e96
type: feature
ordinal: 78000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Upstream stable v0.10.1 includes Slack as a discoverable built-in MCP connector (#3660, c3f4ac87bff4816ab9c7084a4e4ec122d6fb5f17). Pi source 4bd5f3d11a0576ee06aff0c1ea7d7e120d6bb651 with the real catalog revision 39386892056a676feb7cff071807abb72cbb4e96 (MCP SHA-256 522afc14718342083874517e0040c38f9b7a131ebfcd84c3ad9e78879605737c) generates and lists 69 services, but Slack is absent from both list and search; Vercel is a positive control. Upstream compiles the Slack row independently of its downloaded catalog. Pi accepts that metadata shape but does not supply Slack-specific registration wiring. Deliver discoverable Slack MCP and a supported connection path using a legitimate, authorized desktop OAuth registration. Reuse PAPI-48 fixed callback support where appropriate. Do not copy credentials, commit generated snapshots, change other services, or build or publish packages. The finding applies to the exact checked source and input; other catalog revisions and live OAuth were not tested.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 On the normal generated/production catalog path with no user overrides, the real service listing and Slack search show exactly one eligible Slack connector. Demonstrate absence before the fix and presence after it with pinned catalog provenance and another service as a control.
- [ ] #2 The Slack connection uses the supported Slack-hosted MCP endpoint and an authorized pre-registered client with its registered redirect; deterministic offline tests verify authorization and token exchange use the same redirect and do not fall back to dynamic registration or another port. No live secrets in source, catalog fixtures, or tests.
- [ ] #3 Preserve existing catalog and OAuth behavior for other connectors. Record test and review evidence and any unresolved real-registration or live-service coverage limits explicitly.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Match upstream stable v0.10.1’s desktop connection path. Use the Slack-hosted MCP endpoint `https://mcp.slack.com/mcp`, the public desktop client ID `1601185624273.8899143856786`, and the exact registered redirect `http://localhost:3118/callback` with PKCE and state validation. Reuse PAPI-48 fixed-callback handling on both OAuth legs. Do not send a client secret, use dynamic registration, or fall back to a different port. Preserve Slack workspace approval and scopes. Document that Slack may show Claude branding on consent; no Claude install is required.
2. Add Slack once through the existing production catalog and normal Connect action. Preserve catalog precedence, user configuration, and other connectors. Add a short user-facing changelog fragment.
3. Prove default list/search RED/GREEN offline on the normal `catalog:assets` path at catalog `39386892056a676feb7cff071807abb72cbb4e96`; record code pin and generated catalog digest. Verify exactly one eligible Slack result and unchanged Vercel control. Use the existing manager and OAuth suites to verify the real connection path with intercepted responses: expected identity, endpoint, matching redirect, PKCE/state, fixed-port conflict, and no secret or dynamic-registration fallback. Run changed suites, `npm run check`, and `npm run check:test-policy`; obtain independent review of the exact candidate. No live Slack sign-in or MCP calls, copied secrets, generated snapshots, packages, or release actions.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-12-06 — Registration prerequisite investigation; no code changes.

Bound evidence: independent Backlog revision 0a43d0be6982efb04908f6898bf6d8d4485e1805, exact committed PAPI-78 blob 7af0d28a56cf63a6377c9fa6882f8a9e67231f4f (4847 bytes), code HEAD 4bd5f3d11a0576ee06aff0c1ea7d7e120d6bb651. Previous/current assigned ticket references are identical. Native task reload and ff-only task-store synchronization confirmed In Progress and the existing plan. No other task/index changes were present.

Attempt and evidence: read the public documentation via unauthenticated HTTP GET (both 200), not Slack MCP/OAuth APIs:
- https://docs.slack.dev/ai/slack-mcp-server/ — Streamable HTTP endpoint https://mcp.slack.com/mcp; SSE and Dynamic Client Registration unsupported; MCP clients require a fixed registered Slack app identity. Only Marketplace/directory-published or internal apps may use MCP; unlisted apps are prohibited. The page documents confidential OAuth and links desktop clients to PKCE.
- https://docs.slack.dev/authentication/using-pkce/ — PKCE marks the app as a public client; enabling it is one-way without Slack support. Opted-in localhost redirects qualify as desktop redirects. The documented PKCE code exchange omits client_secret. This is general support documentation, not proof that a particular registration is enabled, authorized for Pi, or eligible for MCP.
- Repository docs/mcp-fixed-oauth-callback.md documents the existing exact loopback oauthRedirectUri setting, identical authorization/token-exchange redirect, and no alternate-port fallback. It explicitly does not supply credentials or a catalog entry. Repository MCP code has generic pre-registered identity/secret-env wiring, not a supplied Pi Slack registration.
- Personal Brain keyword lookup returned no relevant registration evidence. Serper search was unavailable (unconfigured key); direct official documentation retrieval succeeded, so search setup is not a blocker.

Exact blocker: no registration-owner evidence supplied to this Episode identifies an MCP-eligible Slack app authorized for Prime Agent Pi, its public client ID/app identity, its enabled desktop authentication mode, or exact registered loopback redirect. Public documentation cannot establish ownership/permission or those app-specific settings. Do not infer that upstream credentials are reusable or that a dummy OAuth fixture proves registration. No secret/configuration discovery outside the task was attempted.

Unblock condition: the owning Conversation obtains registration-owner confirmation of a Pi-authorized MCP-eligible app, its public client ID/app identity, exact registered loopback callback, and enabled PKCE/public-client behavior (or an approved runtime secret path for a permitted confidential-client flow). Do not enable PKCE on an existing app, create a registration, copy credentials, or contact live Slack under this pass. Internal-only registration coverage must not be represented as general public/default availability.

Outcome/limits: default discovery and connectability are still unimplemented and unverified; all acceptance criteria remain unchecked. No generated catalog snapshots, production files, tests, packages, user settings, credentials, or live services were changed. No tests/checks/builds were run because this slice only investigated and recorded the external prerequisite. Task lifecycle remains In Progress; the owning Conversation decides any Blocked status and next action.

The earlier requirement for a separate Pi-owned app or registration-owner approval as a prerequisite is retracted. Upstream stable `8aac8692456c00c01d4e53e60e6d3347a3506559` ships Slack’s documented public desktop client and fixed callback, using PKCE and state without a client secret. Slack’s harness guide publishes that ID for its Claude plugin; the consent page may show Claude. No concrete provider requirement for separate registration was found. The owning Conversation accepted the upstream path for this bounded parity work. Workspace-admin approval, scopes, and provider limits still apply. This decision does not claim a live sign-in or provider endorsement. Resume the existing Episode; no app or credentials should be created.

2026-12-06 — Accepted revised plan 1cea15a5d0e3593454a31a0c4117bf7142ae5333; implementing one default discovery/Connect slice. The separate-app prerequisite is retracted, not a current blocker. Fetched exact public catalog 39386892056a676feb7cff071807abb72cbb4e96: plugins/catalog.v2.json SHA-256 522afc14718342083874517e0040c38f9b7a131ebfcd84c3ad9e78879605737c; models/catalog.v1.json SHA-256 7849be3a586fad0b5671de5b674da2e914745528f8520e9240f87a180befb11d. Normal catalog:assets --catalog-dir generation succeeded (1369 models, 42 transport tuples, 69 MCP services; no fixture flags). Adding the compiled Slack row (not a reserved legacy id), exact-endpoint desktop identity defaults, docs and existing-suite regressions. Initial test launch found no worktree node_modules; installing lockfile dependencies locally without changing dependency versions. Initial ad hoc probe resolved primary workspace imports, so it is not accepted as candidate RED/GREEN proof; rerun against the explicit Episode toolchain. No live Slack OAuth/MCP, app/credential changes, build/package/release actions or user-state writes.
<!-- SECTION:NOTES:END -->
