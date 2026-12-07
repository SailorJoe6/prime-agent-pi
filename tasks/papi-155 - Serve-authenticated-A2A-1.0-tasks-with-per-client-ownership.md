---
id: PAPI-155
title: Serve authenticated A2A 1.0 tasks with per-client ownership
status: In Design
assignee: []
created_date: '2026-12-07T17:23:00Z'
labels: []
milestone: m-7
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.6
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/51f4ce239eb087b742ace5b17c0c7548550e8677/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/47e35144369ece8a28d0d61fd009604e39859311
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/1ad75661b42ec0500cdcce1b01512bc9038455ed
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: feature
ordinal: 155000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream boundary: v0.10.5 033eea1705c5ae953fe7cd7a5e7e7c45317e0dfe -> v0.10.6 51f4ce239eb087b742ace5b17c0c7548550e8677. Actual Pi assessment HEAD: e5c4410a5555fec75e1410d86511af48abe0cbdc.

Full Pi command-registry.ts modes omit a2a and tree has no A2A module. This is not existing agent-message family RPC.

Add --mode a2a JSON-RPC/SSE, public card, loopback default port 7800, required env or private per-run bearer token, optional per-client tokens/file, owner-scoped tasks/contexts, acceptedOutputModes requiring text/markdown, max-context cap default64, public URL for TLS front. Cancellation stops descendants/goals. Maintain user state and existing ACP/RPC/extensibility.

Follow docs/product-contract.md: preserve public v0.9.8 extensibility, Orca/Prime Claw, Python-first execution and existing user state; adapt behavior, not Rust internals. This is research/intake, not completion evidence. No tests or runtime probes ran in this pass.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Authenticated clients can create/stream/cancel tasks; unauthenticated access cannot mutate them.
- [ ] #2 Named clients cannot enumerate/access other clients tasks or contexts; unsupported output mode fails correctly.
- [ ] #3 Context cap and descendant/goal cancellation work and tokens/files remain private.
<!-- AC:END -->
