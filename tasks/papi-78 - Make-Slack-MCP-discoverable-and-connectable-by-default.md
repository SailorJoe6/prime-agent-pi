---
id: PAPI-78
title: Make Slack MCP discoverable and connectable by default
status: In Progress
assignee: []
created_date: '2026-12-06T19:07:00Z'
updated_date: '2026-12-06T23:05:00Z'
labels: []
milestone: m-1
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/pull/3660
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/c3f4ac87bff4816ab9c7084a4e4ec122d6fb5f17
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent-catalog/tree/39386892056a676feb7cff071807abb72cbb4e96
documentation:
  - docs/slack-mcp.md
  - docs/mcp-fixed-oauth-callback.md
modified_files:
  - docs/mcp-fixed-oauth-callback.md
  - docs/slack-mcp.md
  - packages/ai/src/mcp/catalog.ts
  - packages/ai/test/mcp-catalog.test.ts
  - packages/ai/.changes/papi-78-slack-mcp.md
  - packages/coding-agent/src/core/mcp/service-catalog.ts
  - packages/coding-agent/test/mcp-manager.test.ts
  - packages/coding-agent/test/mcp-provider-identity.test.ts
  - packages/coding-agent/test/mcp-service-catalog.test.ts
  - packages/coding-agent/.changes/papi-78-slack-mcp.md
  - packages/ai/src/mcp/local-catalog.ts
  - packages/ai/test/local-catalog.test.ts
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

2026-12-06 — Bounded slice implemented; offline evidence ready for candidate review.

Production change: compiled Slack metadata adds default discovery once without reserving the pre-existing user-server id. The shared host provider factory supplies the documented public desktop client and localhost:3118 redirect only at the exact Slack endpoint when no explicit client identity fields are configured. Explicit custom identities/settings and all other endpoints keep existing behavior. Normal staged Connect, finalized provider, verification and manager refresh use that shared path. No OAuth engine rewrite or catalog schema expansion.

Pinned-catalog RED/GREEN: normal generated assets from 39386892056a676feb7cff071807abb72cbb4e96 retain MCP digest 522afc14718342083874517e0040c38f9b7a131ebfcd84c3ad9e78879605737c and models digest 7849be3a586fad0b5671de5b674da2e914745528f8520e9240f87a180befb11d. From the Episode with explicit Episode tsconfig and temporary empty auth/connection stores, real McpManager host handlers mcp.list_plugins(limit:200), mcp.search_plugins(query:slack), and mcp.search_plugins(query:vercel) show RED at 69 services/Slack absent with new production row removed, GREEN at 70/exactly one eligible not_connected Slack after restoration. Vercel response unchanged byte-for-byte as parsed native JSON. No getServiceCatalog or user override in the probe. Earlier primary-import probe is superseded by this exact Episode-source rerun. Reproduce with npx tsx --tsconfig <Episode>/tsconfig.json /var/folders/4_/twy0wz3s1mq650wnqzn1b8rr0000gq/T/papi-78-evidence-flr39ggi/catalog-probe.ts; artifact directory /var/folders/4_/twy0wz3s1mq650wnqzn1b8rr0000gq/T/papi-78-evidence-flr39ggi contains probe, provenance, native RED/GREEN JSON and test logs (local review artifacts, not shipped assets).

Mutation proof: temporary production Slack row removal makes both PAPI-78 catalog and protocol discovery regressions fail their Slack presence assertions; restored in finally. Child implementation also changed the factory exact-endpoint predicate temporarily to an invalid URL; guarded Connect regression failed expected success vs failed, then production was restored. Initial module-not-found launch failures were not used as mutation evidence.

Focused validation: packages/ai mcp-catalog + mcp-oauth 50/50; coding-agent mcp-manager + mcp-provider-identity + mcp-service-catalog + mcp-catalog-eligibility 113/113. Modified manager and provider-identity suites also pass shuffled seeds 78 and 3118. Identity integration intercepts every fetch, drives real guarded Connect, code exchange (matching redirect, PKCE verifier/challenge, state, no secret or DCR), SDK initialize/tools/list, durable connected state, and public-client refresh. Other URL variants cannot receive the Slack public client. The existing PAPI-48 engine regression proves busy fixed port refuses without another-port attempt. Two old snapshot assumptions were updated after real failures; final full focused runs pass. npm run check and explicit check:test-policy passed once; final check after last test edits is in progress.

Coverage limits: no live Slack sign-in/MCP calls, workspace-admin approval, tenant access or provider endorsement claimed. Public desktop app may show Claude branding; docs disclose it. No new app, copied secrets, credentials/user settings writes, packages/builds/releases, generated snapshot commits or unrelated changes. npm ci --ignore-scripts installed the existing lockfile locally for validation; npm reported 30 pre-existing dependency vulnerabilities (10 moderate, 16 high, 4 critical), no dependency or lockfile edits. Candidate code publication and independent exact-candidate review follow; task status remains In Progress and AC checks remain pending review.

Candidate published: code 3a863b3a697f1f997b16d4f597a5f4511c979689 on origin/JLanders/prime-agent-papi-78-episode-4a816eec, direct ls-remote matched; clean worktree. Final npm run check after all file edits passed (including type/test-policy/installer/push-guard/browser-smoke), and explicit npm run check:test-policy passed. Code and task history remain separate. Independent review admitted for this exact candidate and published task evidence 9cbd0b5621aca400645859c6916a542d743f0bc0, model openai-codex/gpt-6.2-astra at high (launch rejected max as unsupported; strongest advertised level high used). Review has not completed. No merge, lifecycle/status or runtime action taken.

Independent review of code 3a863b3a697f1f997b16d4f597a5f4511c979689 by openai-codex/gpt-6.2-astra (high), task evidence 9cbd0b5621aca400645859c6916a542d743f0bc0 versus accepted plan 1cea15a5d0e3593454a31a0c4117bf7142ae5333 and integration main ace8a55cf3fa2e217edc5e5517d6070d8afbb283. Review completed; two material existing-configuration regressions remain, not default-discovery failures:

1. A settings-declared local catalog entry named slack loses its endpoint on fresh Connect. Reviewer supplied a local slack descriptor for https://workspace.example.test/mcp to resolveMcpServiceCatalog; candidate returned https://mcp.slack.com/mcp and a duplicate-ID diagnostic. Before the change no compiled or pinned-catalog Slack row displaced it. service-catalog.ts inserts all compiled rows before local sources; legacyBuiltin:false does not change order. Impact: a workspace-directed Slack connector is displaced. Suggested proportionate direction: default fills absent ID rather than displacing explicit local entry; preserve legacy reservations.
2. A user-declared HTTP slack server can appear twice with conflicting status in mcp.list_connections. Reviewer called real manager handler with a settings server at the example endpoint, matching in-memory OAuth credential, no record. Result: catalog slack error (cross-endpoint credential) plus user slack pending verification. buildPluginViews suppresses a nonreserved catalog row when user owns the ID; buildConnectionViews emits both. Suggested direction: honor same primary inventory ownership while retaining distinct account IDs. No credential mutation observed.

Review confirms pinned default catalog RED/GREEN 69->70 with one connectable Slack and unchanged Vercel; guarded Connect test covers public identity through exchange, saved connection and refresh. Coverage qualification: guarded mock includes response_types_supported and token_type; upstream stable 8aac8692 login.rs fixture omits both, whereas Pi SDK schemas require them. Neither fixture establishes live Slack response. Offline result is not live success or exact upstream wire-fixture replay; no separate-app prerequisite indicated.

Disposition: findings are recorded for owning Conversation review, not self-authorized repairs. Code remains published unchanged at 3a863b3a697f1f997b16d4f597a5f4511c979689. All AC remain unchecked because preservation defects require disposition. No new slice, merge, status or ownership change, live calls, build or release action. The next step is owner disposition of these concrete in-scope findings.

2026-12-06 — Owning Conversation accepted the two recorded existing-configuration preservation findings for this single revision slice. Starting from published code 3a863b3a697f1f997b16d4f597a5f4511c979689 and task 68fa345b384483e29a084db26d519c5004294a88: make nonreserved compiled Slack fill an absent local ID, preserving legacy reservations; suppress spurious primary connection-inventory catalog duplicate when a user server owns that nonreserved ID, retaining distinct accounts and endpoint-bound credentials. Add offline RED/GREEN catalog-resolution/Connect and real mcp.list_connections regressions; retain pinned default catalog, public OAuth and unaffected connector controls. No generic OAuth rewrite from fixture omissions, live Slack, separate app prerequisite, unrelated production changes, merge, runtime activation or release. Publish revised code/evidence and obtain same-provider independent re-review. Task lifecycle remains In Progress.

2026-12-06 — Both accepted preservation repairs implemented, offline RED/GREEN confirmed. The real local loader also rejected every compiled ID before resolution; changed that reservation to legacyBuiltin only (Linear/Notion retained). Resolver now adds legacy compiled entries, explicit locals in order, nonreserved compiled defaults, then downloaded catalog. Connection inventory skips a catalog account only when its nonreserved connection ID is owned by settings; distinct secondary accounts and user aliases remain visible.

Evidence in /tmp/papi-78-preservation/evidence.json and full per-suite logs: valid real-file canonical RED failed local-catalog 1/4, service-catalog 1/53, manager 3/41, provider-identity 1/11, reproducing rejected Slack, wrong default endpoint and duplicate inventory rows. GREEN all 109 passed; every suite passed shuffled seeds 17 and 83. Commands: npx tsx ../../node_modules/vitest/dist/cli.js --run test/<suite>.test.ts, from packages/ai for local-catalog, packages/coding-agent for mcp-service-catalog/mcp-manager/mcp-provider-identity; shuffle adds --sequence.shuffle --sequence.seed=<seed>. Real mcp.list_connections covers official/custom Slack and acme with matching primary grant/no primary record, distinct secondary account, user alias, dispatch endpoint and unchanged credential controls. Guarded Connect reads real local file through loader/resolver, verifies MCP handshake and persists the explicit endpoint without Slack public identity. That local Connect test supplies a synthetic login grant, not a full local OAuth exchange; existing default Slack test retains offline OAuth/refresh coverage.

Parent broad rerun: AI catalog/OAuth/local-catalog 54 passed; coding manager/provider-identity/service-catalog/eligibility 118 passed. Existing explicit-Episode-tsconfig pinned-catalog probe rerun: 70 services, exactly one connectable Slack, Vercel unchanged against prior GREEN. Saved ai-controls.log, coding-controls.log, catalog-latest.json alongside evidence. npm run check is running; no passing final check claim yet. No live Slack or generic OAuth rewrite; fixture omission remains a coverage limit. Revised publication and independent rereview follow, lifecycle unchanged.

Revised code candidate published 447974f67471174f707ace79ecd8c56b14e2f002 on origin/JLanders/prime-agent-papi-78-episode-4a816eec, direct ls-remote matched; clean code checkout. npm run check passed in full after all revision edits (Biome, test policy, types, installer, 31 push-guard cases, browser-smoke); explicit npm run check:test-policy also passed. Added per-package fragments. All offline evidence above applies to this exact revised candidate. Two prior preservation defects are repaired by test evidence; independent same-provider rereview pending. No live sign-in, lifecycle/status, merge, build, release or runtime action.

Independent rereview completed by openai-codex/gpt-6.2-astra (high; max unsupported) of exact revised code 447974f67471174f707ace79ecd8c56b14e2f002, full contribution against integration main ace8a55cf3fa2e217edc5e5517d6070d8afbb283 plus revision since 3a863b3a697f1f997b16d4f597a5f4511c979689. Reviewed exact published independent task blobs at 68fa345b384483e29a084db26d519c5004294a88 and 1f2b05b5bba34e67b4b49c5f2b7ea4935e9fa5a9: Description, AC and In Progress unchanged; notes/file list/summary are compatible in-scope evidence.

Conclusion: both prior findings repaired; no remaining material defect found against PAPI-78. Real local Slack catalog endpoint wins through guarded Connect and persists without hosted client identity; Linear/Notion remain reserved. mcp.list_connections emits settings-owned nonreserved primary ID once, with distinct catalog account and user alias still visible and dispatched to correct respective endpoints; grants are not rewritten. Reviewer compared pinned probes: removing Slack from revised 70-row listing leaves original 69 rows in order; one eligible Slack result and Vercel unchanged.

Reviewer inspected supplied 54 AI + 118 coding test results, not a fresh run. Local Connect uses synthetic grant for real handshake/stores; hosted-Slack test separately covers offline exchange, PKCE/state, exact fixed redirect and refresh. Neither fixture proves live authorization, workspace approval or scopes. All previously disclosed live/fixture coverage limits remain. Independent review is evidence for owner disposition, not merge/lifecycle authority. No live Slack, status change, merge, release, build or runtime activation.

2026-12-06 — Owner accepted reviewed candidate 447974f67471174f707ace79ecd8c56b14e2f002 and final evidence 97d75b6f4572504af1a5c5ee692a4f6985bba097 for one readiness slice. Direct origin/main verified ace8a55cf3fa2e217edc5e5517d6070d8afbb283; Episode HEAD/upstream verified exact accepted candidate, clean. Ordinary-merge that exact main into this existing Episode branch only; stop on drift, conflict or unexpected validation result. Validate combined catalog/offline OAuth/fixed callback/config override/inventory controls, modified suites with distinct shuffles, pinned 70 minus Slack equals original 69/Vercel unchanged, npm run check and explicit test-policy. Publish combined candidate normally and obtain exact-HEAD same-provider independent review. No task status change, live Slack, main mutation, rebase/reset/force/replacement, packages/runtime/release or new scope. Brief ticket-only publication; no lock held through tests.

2026-12-06 — Readiness combined candidate published e426e1619def66a6fa8911630d4ddeab2f338e2d on existing origin/JLanders/prime-agent-papi-78-episode-4a816eec; direct ls-remote matched, clean checkout. Ordinary ort merge parents are accepted candidate 447974f67471174f707ace79ecd8c56b14e2f002 and exact authorized integration main ace8a55cf3fa2e217edc5e5517d6070d8afbb283, no conflicts. Direct origin/main verified exact target before merge and before candidate publication. No main mutation/rebase/reset/force/replacement.

Combined-tree evidence /tmp/papi-78-readiness/evidence.json and full logs: packages/ai mcp-catalog3 + mcp-oauth47 + local-catalog4=54; packages/coding-agent manager41 + provider-identity11 + service-catalog53 + catalog-eligibility13=118. All 172 pass normal run and each distinct shuffle seed17/83; commands from respective package roots npx tsx ../../node_modules/vitest/dist/cli.js --run test/<named-suite>.test.ts (shuffle --sequence.shuffle --sequence.seed=<seed>). Covers offline OAuth request/body, PKCE/state, exact fixed callback/no alternate port/secret/DCR, local override Connect, settings-owned inventory deduplication and distinct accounts/aliases/endpoints. npm run check passed in full with no fixes; separate npm run check:test-policy passed, git diff --check clean.

Existing explicit-Episode-tsconfig normal-production catalog probe on pinned39386892056a676feb7cff071807abb72cbb4e96: 70 rows, removing Slack exactly equals original69 in order, one eligible Slack search result and Vercel unchanged. Prior source/generated digests retained. No generated asset commit. Reviewer will assess exact combined HEAD and published task evidence; independent review pending.

Limits unchanged: offline only; local Connect synthetic grant exercises real handshake/stores, hosted Slack fixture separately covers OAuth exchange/refresh. Neither proves live Slack sign-in, workspace approval or granted scopes; possible Claude branding disclosed. Upstream fixture omissions remain coverage limits, no generic OAuth rewrite. No live calls, task status edit, product-main merge, build/package/release/runtime action. Ticket-only publication separate from code, no lock held during tests/review.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Published code 447974f67471174f707ace79ecd8c56b14e2f002 provides default Slack discovery/public desktop OAuth and preserves explicit local catalog endpoints and settings-owned connection rows. Offline RED/GREEN regressions, 172 focused tests, shuffled modified-suite runs, repository check/test-policy and pinned catalog controls passed. Same-provider independent Astra rereview confirms both prior findings repaired and no remaining material defect found. Live Slack authorization, workspace approval and scopes remain untested; fixture limitations and possible Claude branding disclosed. Task remains In Progress for owning Conversation disposition; no merge, release or runtime activation.
<!-- SECTION:FINAL_SUMMARY:END -->
