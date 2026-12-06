---
id: PAPI-31
title: Page and search the saved-session roster
status: In Progress
assignee: []
created_date: '2026-11-22T22:18:00Z'
updated_date: '2026-12-06T01:45:00Z'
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
  - packages/coding-agent/src/modes/agents-view/agents-view-state.ts
  - packages/coding-agent/test/agents-view-state.test.ts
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

5. Apply the owner-accepted targeted review corrections without expanding scope: combine full saved descendant costs with live-authoritative canonical overlaps once, prove rendered8/26 totals stable through paging and live updates, and reload the resolved scope first page once after truly vanished-scope exhaustion while retaining query/identity and stale-response guards. Keep negotiated delivery bounds and legacy behavior; validate focused regressions, affected suites and repository checks, then publish separate task/code evidence and stop for owner review.

6. Correct the remaining saved-only-parent recovery defect: verify retained ancestor scopes nearest-first with fresh bounded saved-page responses before dropping them; use global only when no scope survives. Keep query and generation fences, prove the actual-helper/on-disk public-view regression RED then GREEN, preserve the existing cost/global tests, publish separate task/code evidence and stop for owner review.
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

Targeted revision of published candidate 0669569f7be3d144930459112e08ab09c9b50048 after owner acceptance of Astra sub-b33625a4 findings. The earlier slice-2 aggregate-cost claim did not establish mixed live/saved totals, and the earlier missing-context test did not prove recovery of a genuinely vanished scope. Those claims are narrowed by the regression evidence below; status remains In Progress.

Implemented additive recursive totals using existing canonical identities and RLM lineage accounting. Optional complete-saved rollups supply hidden saved cost/count remainders; loaded saved overlap and nested hidden remainders are removed once before adding live-authoritative costs. No wire/schema change. Rendered regressions prove live parent2 + unloaded archived child6 =8, and archived parent0 + live child20 (saved snapshot1) + unloaded archived sibling6 =26. Totals stay stable after hidden rows load and increase by3 after live costs increase by3. Canonical aliases produce one actual session row. Old fixtures that combined live20 with7 of hidden saved cost now correctly expect27, with explicit saved own0 and archived child7 fixtures.

When exhausted saved pages cause a missing scope frame to drop, reconciliation requests page0 of the resolved global or surviving-parent scope exactly once. The request preserves the existing query; generation checks fence obsolete page completion and destination selection. Public rendered/navigation tests cover truly absent roots, retained query without editing it, usable destination rows and ignored late obsolete responses. No eager catalog drain, new transport, or speculative per-query performance work.

Validation: the four new regressions failed on the published candidate before production edits (/tmp/papi31-revision-red.log and -red-query.log): displayed2 vs8,20 vs26, and missing destination fetch in both global/parent cases. Focused four green /tmp/papi31-revision-focused-fixed.log. First post-fix test attempt had one assertion count the subagent-summary pseudo-row as a duplicate session; corrected predicate to count only agent/subagent rows, retained failure /tmp/papi31-revision-focused.log. Full agents-view-mode.test.ts76/76 passed shuffle31 and131, logs /tmp/papi31-revision-mode-seed31.log and -seed131.log. Commands from packages/coding-agent: npx tsx ../../node_modules/vitest/dist/cli.js --run test/agents-view-mode.test.ts --sequence.shuffle --sequence.seed=31 (then131).

Affected run: RLM_DEPTH=0 npx tsx ../../node_modules/vitest/dist/cli.js --run test/agents-view-state.test.ts test/saved-session-page.test.ts test/daemon-protocol.test.ts test/daemon-client.test.ts test/daemon-supervisor-lazy-subagents.test.ts test/daemon-mode.test.ts. All206 daemon/helper/protocol/client/socket/standalone cases passed; two legacy reconnect fixtures in state suite timed out,306/308 overall (/tmp/papi31-revision-affected.log). Exact HEAD source already called refreshSavedSessionPageAnchors on successful heartbeat and refreshSavedSessions for negotiated paging; existing minimal fixtures omitted those methods while advertising every capability. Corrected shared anchor-refresh stub and made those two legacy clients exclude saved_session_pages; retained all behavior assertions, no production reconnect change or timeout increase. Full state suite evidence and final root checks recorded below.

Existing delivery bounds and legacy behavior remain unchanged: at most200 saved rows including context and200 metadata entries per response; unpaged/ACP contract unchanged. Internal scans/memory/per-row bytes are not bounded, and no persistent catalog snapshot is claimed. Disposable test fixtures only; no provider calls or live daemon restart/activation, migration, merge, release or lifecycle/ownership write.

Final validation: full agents-view-state.test.ts102/102 passed shuffle17 and73 after the fixture corrections, logs /tmp/papi31-revision-state-seed17.log and -seed73.log. Package-root commands: npx tsx ../../node_modules/vitest/dist/cli.js --run test/agents-view-state.test.ts --sequence.shuffle --sequence.seed=17 (then73). Final npm run check passed925 files with NO fixes: test-policy, typecheck, installer,31 push-guard cases and browser smoke all passed (/tmp/papi31-revision-root-check-final.log). Initial rootcheck had formatted2 in-flight files and also passed; final check is on stable restored sources. The four baseline RED cases prove the targeted tests detect the original defects; no tests skipped by configuration, retry wrappers or timeout inflation. Candidate is for owner review, not merge or activation.

Owner-accepted correction of candidate 62f5dd30acbaecf252a06093e12b73e6f556cc56: mixed-family costs and empty-global recovery were confirmed fixed; only nearest surviving saved-only-parent recovery remained. Earlier surviving-parent fixture incorrectly returned A inside missing B scoped results. Production savedSessionPage scopes before anchors, so those results cannot prove whether A survives. That earlier green case did not establish production parent fallback.

The view now retains frames until fresh bounded responses establish the nearest surviving ancestor, probing from the nearest parent with the unchanged query/anchors and generation checks after every await. It publishes only the verified destination page and its actual scope; global is used after no retained scope survives. Previous usable rows remain on errors, and destination reconciliation does not issue a duplicate first-page request. No server, wire/schema, cost accounting, legacy/unpaged/ACP or performance change.

Replaced the unrealistic surviving-parent fixture with public runAgentsViewMode/Enter/render navigation backed by savedSessionPage(await SessionManager.list(dir, dir), command). Real JSONL A, B, A child and B child are created in a unique temporary directory; B and B child are then removed, live roster is empty, and unchanged query usable refreshes from B to saved-only A and its visible child. Disposable views/files are cleaned in finally. Existing empty-global, cost and stale-response tests retained. Baseline production failed public scoped-header assertion (rendered global) in /tmp/papi31-parent-red.log; focused fixed test passed in /tmp/papi31-parent-focused.log.

A proposed terminal-append extension was withdrawn after actual helper inspection: an existing scoped root is emitted before descendants, and a missing root yields empty terminal page0. No unrequested catalog snapshot/stale-cache guarantee was added. Crossing source edits caused two initial checks to be intentionally terminated; their logs are /tmp/papi31-parent-affected-interrupted-source-edit.log and /tmp/papi31-parent-root-check-interrupted-source-edit.log. They are not pass evidence. The minimal first-page fix was restored; the remaining restoration difference was Biome-only line wrapping. No test failures were retried to green.

Final validation: from packages/coding-agent, npx tsx ../../node_modules/vitest/dist/cli.js --run test/agents-view-mode.test.ts --sequence.shuffle --sequence.seed=31 and then131 each passed76/76 on final template-literal fixture; /tmp/papi31-parent-mode-final-seed31.log and -seed131.log. Initial seed31/131 runs also passed before the style-only fixture correction. Full affected command used RLM_DEPTH=0 and explicit Episode-local PRIME_AGENT_KERNEL_PYTHON/PRIME_AGENT_KERNEL_VENV/PYTHONPATH (no global Python fallback): npx tsx ../../node_modules/vitest/dist/cli.js --run test/agents-view-mode.test.ts test/agents-view-state.test.ts test/saved-session-page.test.ts test/daemon-protocol.test.ts test/daemon-client.test.ts test/daemon-supervisor-lazy-subagents.test.ts test/daemon-mode.test.ts. All384/384 passed in /tmp/papi31-parent-affected.log, including existing cost/global/stale-generation/legacy/socket/standalone behavior.

Root npm run check final passed925 files with NO fixes, errors, warnings or infos; test-policy, tsgo, installer,31 push-guard cases and browser smoke passed in /tmp/papi31-parent-root-check-final.log. Initial stable root check passed but formatted one file and reported a template-literal style INFO (/tmp/papi31-parent-root-check.log); the fixture expression was corrected, both mode seeds rerun, final check clean. An attempted package-root npm run check:test-policy had no such package script; root-native check:test-policy passed separately and inside final check. No retries, skips, timeout inflation, live provider calls, live restart, activation, migration, merge, release, ownership or lifecycle writes. Paged delivery remains<=200 saved rows including context and<=200 rollup entries, legacy/unpaged/ACP unchanged; internal scans/memory/per-row bytes remain unbounded and inline subtree expansion is one-page preview. In Progress for owner review; stop after publication/report.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Implemented negotiated saved-session paging/search, mixed live/saved recursive totals, and authoritative nearest-surviving-parent scope recovery. A real saved-page helper and on-disk public-view regression now prove saved-only A survives removal of scoped B without query edits; global/cost/stale-response regressions remain green. All384 affected tests and both76-test view shuffle runs pass; final repository checks pass. Delivery bounds and legacy behavior remain unchanged; internal scans/per-row bytes remain unbounded and inline preview is one page. In Progress for owner review; no merge, release or activation.
<!-- SECTION:FINAL_SUMMARY:END -->
