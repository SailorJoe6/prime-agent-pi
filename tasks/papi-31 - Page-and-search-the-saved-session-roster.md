---
id: PAPI-31
title: Page and search the saved-session roster
status: In Progress
assignee: []
created_date: '2026-11-22T22:18:00Z'
updated_date: '2026-12-06T01:14:00Z'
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
  - packages/coding-agent/.changes/papi-31-paged-saved-roster.md
  - packages/coding-agent/docs/sessions.md
  - packages/coding-agent/src/modes/agents-view/agents-view-mode.ts
  - packages/coding-agent/src/modes/daemon/daemon-mode.ts
  - packages/coding-agent/src/modes/daemon/daemon-protocol.ts
  - packages/coding-agent/src/modes/daemon/daemon-supervisor.ts
  - packages/coding-agent/src/modes/daemon/saved-session-catalog.ts
  - packages/coding-agent/src/modes/daemon/saved-session-page.ts
  - packages/coding-agent/test/agents-view-mode.test.ts
  - packages/coding-agent/test/daemon-client.test.ts
  - packages/coding-agent/test/daemon-mode.test.ts
  - packages/coding-agent/test/daemon-protocol.test.ts
  - packages/coding-agent/test/daemon-supervisor-lazy-subagents.test.ts
  - packages/coding-agent/test/saved-session-page.test.ts
type: feature
ordinal: 31000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
v0.10.1 paged roster fixture, ba119a481. Agents view + saved catalog. Keep existing paths/IDs, live/detached rows and selection; no Rust archive migration. ACP list need not depend on this UI.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 With >200 fixture sessions initial roster shows newest 200.
- [x] #2 Scrolling brings in older rows without duplicates.
- [x] #3 Search finds a session beyond loaded rows.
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

Slice 2 implements negotiated daemon row delivery and Agents-view integration. Optional saved_session_pages capability, protocol 7/schema 33, command list_saved_sessions_page; existing list_saved_sessions and its streaming result remain unchanged. Each paged response includes at most 200 saved rows INCLUDING required context and at most 200 rollup entries. No eager session_list_item/progress rows on this command. Server uses the existing canonical identities, recency, shared search/query language, scope/ancestry and empty-row rules. Query runs over the full saved catalog before paging. Anchors are stable across a cursor traversal; nextOffset covers the deduped eligible sequence. Saved-row descendant count/cost/hasChildren metadata is computed over the full saved index but emitted only for returned rows. This preserves discovery of unloaded RLM descendants and same-depth rosterParent edges without changing lineage accounting.

Agents view checks negotiated capability, fetches another page only on boundary navigation, merges by canonical path, searches beyond loaded pages, and fences stale query/refresh/subtree results. Query/scope restart page0; saved anchors preserve selection/live/detached/heartbeat and ancestry. Full-list fallback covers old daemons, including downgrade from a cached paged view. On-demand inline expansion loads a single bounded subtree preview; the scoped view supports continued subtree paging. Saved rollups do not overwrite live row data. Docs sessions.md and existing changelog fragment updated.

Validation commands from packages/coding-agent: RLM_DEPTH=0 npx tsx ../../node_modules/vitest/dist/cli.js --run test/daemon-protocol.test.ts test/daemon-client.test.ts test/saved-session-page.test.ts test/daemon-supervisor-lazy-subagents.test.ts test/daemon-mode.test.ts: 206/206 passed. RLM_DEPTH=0 npx tsx ../../node_modules/vitest/dist/cli.js --run test/saved-session-page.test.ts test/daemon-supervisor-lazy-subagents.test.ts --sequence.shuffle --sequence.seed=17 (and seed73): 30/30 each. Actual socket test uses 207 direct valid JSONL files and a disposable supervisor/catalog subprocess, proving initial/remainder row cap, bounded ancestor/anchor metadata, full hidden-content search, no row progress leak and unchanged legacy full response/progress. Standalone handler tested with205 saved sessions. New-client/old-daemon covers schema32 with/without advertised capability and schema33 without it; old-client/new-daemon legacy list remains unchanged.

Mutation evidence: removing server cap, disabling server query, and dropping full server rollups each fail actual socket and helper regressions; all restored byte-for-byte. View mutations disable stale generation, next-page dispatch, and returned metadata lookup and fail public navigation/search/ancestry regressions; all restored. Evidence: /tmp/papi31-daemon-tests-final.log; /tmp/papi31-daemon-shuffle17-final.log; /tmp/papi31-daemon-shuffle73-final.log; /tmp/papi31-daemon-{cap,query,rollup}-mutation.log; /tmp/papi31-daemon-evidence.md.

Failed attempts were not retried-to-green: initial existing supervisor reservation failure reproduced with baseline production; corrected obsolete fixture hook to rlmLedgerSiblings and used a concrete entered-deferred.207 SessionManager-created fixtures exceeded the30s test bound under parallel load; replaced setup with direct valid JSONL writes, no timeout increase. Existing daemon-mode expectations inherited worker RLM_DEPTH=1; explicit RLM_DEPTH=0 restored intended top-level test input. Shuffle17 found existing prototype spy leak; fixture afterEach now restores mocks. Initial rollup test canonical /var vs /private/var expectation fixed via realpath. These changes are test isolation/fixture repairs, not unrelated production repairs. Earlier root check passed but autoformatted2 in-flight files; final stable root check recorded below.

Limits: bounds external daemon-to-client ROW delivery and metadata count, not internal saved-catalog scans/IPC, catalog memory, or bytes in a single row. Offset pages are not a persistent snapshot when catalog contents change. Inline subtree expansion previews one bounded page and directs users to scoped paging for further descendants. Validation uses disposable sockets/catalog subprocesses only. Python was not launched; tests set checkout-local PRIME_AGENT_KERNEL_PYTHON/PRIME_AGENT_KERNEL_VENV/PYTHONPATH explicitly to prevent global fallback. No live restart, activation, merge, release, new persistent store, saved-file migration, ACP change, or unrelated unpaged consumer change.

Final Agents-view validation from packages/coding-agent: npx tsx ../../node_modules/vitest/dist/cli.js --run test/agents-view-mode.test.ts --sequence.shuffle --sequence.seed=31 and --sequence.seed=131 each passed72/72. Public input navigation proves200→400→600, full-catalog remote search, live/detached/old selection, query/refresh/subtree races, page failure usability, scoped context and capability downgrade fallback. Public Enter/expand regressions prove unloaded RLM and same-depth roster children remain discoverable, canonical file aliases work on live subagents, partially loaded same-depth subtrees fetch on explicit expand, and saved cost metadata cannot lower a loaded live child's aggregate. Final two-fix mutation fails both regressions then source restored. View evidence directory: /var/folders/4_/twy0wz3s1mq650wnqzn1b8rr0000gq/T/papi31-view-evidence-e4pwzn3g (final-seed31.log, final-seed131.log, final-tsgo.log, mutant-*.log, failed-attempts.txt). Initial view61/62 failure was missing selection sync after remote query; fixed production. Later65/66 timeout was a minimal reconnect test harness lacking persistentState; optional read fixed. A public unloaded-child probe failed before the metadata repair and is retained as green regressions. No retry wrappers.

Final stable root npm run check passed after exact restoration: Biome925 files, NO fixes; test-policy, tsgo, installer, push-guard31, browser-smoke all passed. Full output /tmp/papi31-root-check-final.log. AC1: standalone205 and socket207 fixtures prove newest200 initially and strict response row budget including anchors. AC2: actual view navigation and socket remainder prove older rows arrive without duplicate identities. AC3: actual socket hidden-content search plus view query finds beyond-loaded results before scrolling. All three criteria checked from executed evidence. Independent expert review has not been completed; status remains In Progress for owning Conversation disposition.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Implemented negotiated 200-row saved-session delivery and Agents-view paging/search, with bounded ancestry metadata, on-demand subtree preview, stale-response guards, and legacy full-list fallback. All three acceptance criteria have executed protocol/view evidence. Final root checks and focused shuffled suites pass. Internal catalog scanning and per-row bytes remain unbounded; inline subtree preview is one page, scoped view supports further paging. No activation, merge, release, or lifecycle change.
<!-- SECTION:FINAL_SUMMARY:END -->
