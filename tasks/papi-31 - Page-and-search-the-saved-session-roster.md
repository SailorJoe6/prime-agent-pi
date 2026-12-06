---
id: PAPI-31
title: Page and search the saved-session roster
status: In Progress
assignee: []
created_date: '2026-11-22T22:18:00Z'
updated_date: '2026-12-06T00:48:00Z'
labels: []
milestone: m-1
dependencies: []
references:
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/8aac8692456c00c01d4e53e60e6d3347a3506559/crates/pa-tui/tests/agents_view_paged_catalog.rs
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/6cd28f90e2391441850485c94b3ff099f579ef7a/packages/coding-agent/test/saved-session-catalog.test.ts
documentation:
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/dfba53a40c277c8341930024b014ffbdaf7e1e68/docs/upstream-feature-inventory.md#daemon-terminal-packaging-and-accounting-findings
modified_files:
  - packages/coding-agent/src/modes/agents-view/agents-view-mode.ts
  - packages/coding-agent/test/agents-view-mode.test.ts
  - packages/coding-agent/docs/sessions.md
  - packages/coding-agent/.changes/papi-31-paged-saved-roster.md
type: feature
ordinal: 31000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
v0.10.1 paged roster fixture, ba119a481. Agents view + saved catalog. Keep existing paths/IDs, live/detached rows and selection; no Rust archive migration. ACP list need not depend on this UI.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 With >200 fixture sessions initial roster shows newest 200.
- [ ] #2 Scrolling brings in older rows without duplicates.
- [ ] #3 Search finds a session beyond loaded rows.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Adapt the saved catalog behavior from upstream `ba119a481` and `agents_view_paged_catalog.rs`, not its Rust sidecar backfill. In the Agents view, initially load the newest 200 saved sessions by the existing catalog recency order, with a stable tie break. Use the existing TypeScript saved catalog and its JSONL/ledger readers; preserve paths, IDs, metadata, and actions. Bound initial page delivery without introducing a new persistent store. If paging crosses the daemon boundary, make it optional and capability-gated; retain the existing unpaged contract, degrade with a local slice of legacy results, and test both client/server compatibility directions per AGENTS.md. Leave ACP list and other unpaged callers independent.
2. In `agents-view-mode.ts`, extend the current saved-catalog refresh/reconciliation path: indicate older saved rows are available, fetch the next page when navigating to the end, and merge by existing canonical identity without duplicate rows. Keep live roster updates, detached rows, ancestry and selection by identity; do not treat an unloaded selected row or ancestor as missing. Keep saved refreshes and late page results from clobbering newer state or resetting selection. Keep already loaded rows usable on page failure.
3. Use the current Agents view query matching and scope rules across the saved catalog, including rows from beyond the loaded pages. Show that search is still working rather than prematurely reporting no results. Clearing/changing the query or reconnecting must not let an old response override the current query or selected row.
4. Adapt `saved-session-catalog.test.ts` and the existing Agents view tests. With >200 saved fixtures (e.g. 600), check exact initial membership/order and no eager older page delivery on the supported path, scroll across page boundaries with no gaps or duplicates, and find an oldest-only match before its page has been loaded. Include a live/saved overlap and detached-row and selection checks across paging/search/refresh. Keep existing saved actions and unpaged behavior covered. Run each modified test file from the package root, use seeded runs if async ordering changes, confirm the AC tests fail with the corresponding behavior disabled, and run `npm run check`. Add a coding-agent changelog fragment and record executed evidence against the three ACs; no runtime activation or release.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Slice 1: add local paging over legacy daemon catalog results in the Agents view: newest 200 saved rows initially, navigation reveals older rows, and search keeps the complete catalog available. Preserve full catalog reconciliation for ancestry/scope, live overlap, and selection. This is a partial implementation: list_saved_sessions still transfers the complete catalog; optional capability-gated daemon-side page delivery remains a later slice. No AC is claimed complete until focused tests and remaining delivery requirements are verified.

Slice 1 implemented: Agents view local saved-only membership starts at newest 200 (modified descending, stable canonical identity tie break); configurable end navigation reveals another 200. Full catalog/index remains authoritative for search, scope, ancestry and recursive counts. Live overlap/detached rows, heartbeat/context rows, selected older row, and window across reentry are preserved. Loading/searching feedback avoids premature empty results. Documentation: packages/coding-agent/docs/sessions.md. Fragment: packages/coding-agent/.changes/papi-31-paged-saved-roster.md.

Validation: packages/coding-agent/test/agents-view-mode.test.ts passed 59/59 normally and with shuffle seeds 31 and 131. Four PAPI-31 cases use 600 reversed fixtures with ties crossing the 200 boundary and unique oldest-only transcript search. Five deliberate production mutations failed as expected: unbounded membership (3 failures), no expansion (2), windowed search (2), no selected anchor (1), no ancestry retention (1); restored production before final runs. Evidence logs: /var/folders/4_/twy0wz3s1mq650wnqzn1b8rr0000gq/T/papi-31-local-paging-k2bykjcl. Root npm run check passed (Biome no fixes; test-policy, typecheck, installer, 31 push-guard cases, browser smoke). npm ci --ignore-scripts installed locked dependencies; npm reported 30 audit findings, not changed in this slice.

AC evidence is limited to LOCAL roster behavior: initial 200, all 600 after navigation with no duplicates, and oldest-only search before expansion all pass. ACs remain unchecked because the complete requested implementation still needs capability-gated daemon page delivery and corresponding compatibility/catalog tests; this slice still eagerly transfers the complete saved catalog. No protocol change, ACP change, new persistent store, runtime activation, merge or release.
<!-- SECTION:NOTES:END -->
