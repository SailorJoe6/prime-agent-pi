---
id: PAPI-103
title: Switch the saved-session search between titles and message text
status: In Design
assignee: []
created_date: '2026-12-07T17:22:00Z'
labels: []
milestone: m-7
dependencies:
  - PAPI-31
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.6
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/51f4ce239eb087b742ace5b17c0c7548550e8677/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/44da33d6965d6a171001256b97b7265274756087
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: feature
ordinal: 103000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream boundary: v0.10.5 033eea1705c5ae953fe7cd7a5e7e7c45317e0dfe -> v0.10.6 51f4ce239eb087b742ace5b17c0c7548550e8677. Actual Pi assessment HEAD: e5c4410a5555fec75e1410d86511af48abe0cbdc.

Pi full reads: modes/daemon/saved-session-page.ts and saved-session-catalog.ts; modes/agents-view/session-view-search.ts. PAPI-31 already covers full-catalog query/paging and hidden-content search, but does not specify a title/messages toggle. Existing search must be retained, not regressed.

Add or establish equivalent distinct message-search mode over user/assistant text with ancestors, stale-response fencing, trimmed/debounced query, and safe negotiated daemon capability where needed. Final upstream binding is Ctrl+G, not initial PR Ctrl+F; bindings remain configurable. Top-level-only upstream scope is not a reason to remove Pi deeper search.

Follow docs/product-contract.md: preserve public v0.9.8 extensibility, Orca/Prime Claw, Python-first execution and existing user state; adapt behavior, not Rust internals. This is research/intake, not completion evidence. No tests or runtime probes ran in this pass.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Distinct title/message modes work for saved sessions beyond the first page and preserve ancestors/selection.
- [ ] #2 Late results cannot override current mode/query; old daemon degrades locally.
- [ ] #3 Record whether existing PAPI-31 source already supplies backend search; implement only missing outcome.
<!-- AC:END -->
