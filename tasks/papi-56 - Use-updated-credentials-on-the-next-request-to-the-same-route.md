---
id: PAPI-56
title: Use updated credentials on the next request to the same route
status: Done
assignee: []
created_date: '2026-11-22T22:19:00Z'
updated_date: '2026-12-09T07:30:00Z'
labels: []
milestone: m-3
dependencies: []
references:
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/a05bcb6951a143cc6f0415ba547c82988ead8b46
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/6cd28f90e2391441850485c94b3ff099f579ef7a/packages/coding-agent/src/core/auth-storage.ts
documentation:
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/dfba53a40c277c8341930024b014ffbdaf7e1e68/docs/upstream-feature-inventory.md#providers-model-selection-and-web-search
type: feature
ordinal: 56000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
v0.10.3 live renewal is distinct from v0.10.4 retry after rejection. Observe newly supplied credentials within the selected account without restarting a session. Keep expiry coordination and never change provider or account implicitly.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Replace a synthetic unexpired credential for the selected account between two captured requests. Only the second request uses the new fixture revision.
- [x] #2 Updating an unrelated account leaves the session’s requests unchanged. No live login, cross-account fallback or rejection retry is required.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. In one existing Pi session, capture outbound model requests with a fake provider and isolated credential storage. Use a second storage instance to replace the selected account’s unexpired fixture between calls. Prove the stale behavior on the baseline, then require the original request to keep its original credential and the next request to use the new one on the same provider/model/route. Update an unrelated credential and verify that the selected account and request auth stay unchanged. Use existing account identity where available; do not add account selection or silently substitute a different identity into an occupied slot.
2. Refresh the relevant persisted credential view at the existing request-auth boundary (`createAgentSession` stream → `ModelRegistry.getApiKeyAndHeaders` → `AuthStorage`). Released v0.10.3 resolves live auth once per provider call before dispatch; Pi already resolves per call but can read cached `AuthStorage.data` for unexpired credentials. Prefer a small backend-aware read before resolving the key and related headers; do not rebuild the session or catalog, add synchronous lock waits to streaming, or change provider/source precedence. Preserve last-good read behavior and the existing lock/recheck/write path for expired OAuth credentials. Do not add rejection retry or implicit fallback.
3. Run the modified regression and auth/registry suites offline, checking expiry coordination with mocks and explicit ordering where needed. Run `npm run check` and add a coding-agent changelog fragment. Do not use a live login, real credentials, or network provider calls.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Source-only integration verified on remote main `c2b5580dbcd9809ca454ff1764968416f44e7121`. The publication-skip marker preserves reviewed tree `3723bd7a19146918ae2f48f3203f935772039b7a` from `65c0bf196a16b40cb4be7a34679e43615426c998`. Independent Astra review found no remaining material issue. Mocked requests demonstrated same-account renewal on the same route, with unrelated updates leaving the selected account unchanged. Unknown grants are not silently adopted. The optional schema-42 daemon capability carries only an explicit provider reload request, not credentials; protocol 7 and startup requirements are unchanged.

Final auth/MCP delta: 91/91 affected offline tests and npm run check passed. Prior passive-state repair: 214/214 affected offline tests and check passed. At the earlier wire checkpoint, matched offline daemon runs passed 133/133 on base and 134/134 on candidate; an earlier candidate run passed 132/134, and the cause of its two failures was not isolated. The reviewer inspected source without rerunning tests. No live OAuth, end-to-end MCP login, release, activation, or cleanup was performed.
<!-- SECTION:NOTES:END -->
