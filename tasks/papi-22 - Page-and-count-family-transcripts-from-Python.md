---
id: PAPI-22
title: Page and count family transcripts from Python
status: Done
assignee: []
created_date: '2026-11-22T22:18:00Z'
updated_date: '2026-12-07T11:56:00Z'
labels: []
milestone: m-3
dependencies: []
references:
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/c8cbb5ba718d15f024eb21dd2c1f113375ccf5e2
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/6cd28f90e2391441850485c94b3ff099f579ef7a/prime-agent-runtime/src/rlm/__init__.py
documentation:
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/dfba53a40c277c8341930024b014ffbdaf7e1e68/docs/upstream-feature-inventory.md#python-shell-and-durable-session-control
  - packages/coding-agent/docs/rlm-runtime.md
modified_files:
  - packages/coding-agent/docs/rlm-runtime.md
  - packages/coding-agent/src/core/agent-observe.ts
  - packages/coding-agent/src/core/agent-session.ts
  - packages/coding-agent/src/core/session-manager.ts
  - packages/coding-agent/src/modes/daemon/daemon-mode.ts
  - packages/coding-agent/test/daemon-mode.test.ts
  - packages/coding-agent/test/session-manager/file-operations.test.ts
  - packages/coding-agent/test/suite/agent-session-observe.test.ts
  - prime-agent-runtime/src/rlm/__init__.py
  - prime-agent-runtime/test/test_subagent_registry.py
  - packages/coding-agent/.changes/papi-22-session-transcripts.md
  - packages/coding-agent/src/core/session-transcript.ts
  - packages/coding-agent/test/session-transcript.test.ts
type: feature
ordinal: 22000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
v0.10.3 paged family transcript reads and counts, runtime + daemon active-branch transcript. Live observation/list are not a paged history API; no global session search. Preserve existing Python callers, session IDs and legacy records; negotiate optional daemon features.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Multiple pages include numbered pre-compaction messages without duplicates.
- [x] #2 Family selection/role filter and count agree for matching rows.
- [x] #3 Unrelated session returns no data.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
### Operator-approved shared task write permission

- Before any native task edit, commit, or push (including plan, notes, AC evidence, metadata, or an automatic timestamp), stop your code/tests and any code-writing delegates. Report the proposed exact update to your owning Conversation, and wait without editing for a fresh short coordinator grant naming PAPI-22, the current task tip, the writer, and the permitted fields.
- The owning Conversation owns lifecycle status and is the default shared Backlog publisher. The Episode may be named to write content at a checkpoint. Startup, execute, checkpoints, candidate reporting, Ready and Done do not themselves confer write permission. No whole-execute grant, foreign edit, or retroactive permission.
- Under an actual grant, perform only the permitted native update, publication and readback. Report the result and wait for owner verification and explicit window release before resuming that writer's code/tests. Do not hold a slot through that writer's implementation or tests, or freeze unrelated work.
- If canonical bookkeeping is due without permission, report and propose it, then wait before writing. Reads and safe synchronization under the normal workflow remain permitted. Mandatory bookkeeping does not supply write authority.

### Implementation

1. Add the pinned upstream Python surface in `prime-agent-runtime/src/rlm/__init__.py`: `await rlm.session.messages(start=-10, limit=10, role="*", agent=None)` and `await rlm.session.count(role="*", agent=None)`, with keyword-only `role`/`agent` on messages and `agent` on count. Return typed rows with existing entry ID, filtered zero-based index, role, text, timestamp and raw stored message. Use oldest-first order, negative starts relative to the filtered end, role glob or tuple of globs, nonnegative limits, and zero limit for count. Reuse the existing Python selector normalization for family handles and roster rows.
2. Share a transcript projection and filter between pages and count. In the TypeScript host, read the durable active branch (`SessionManager.getBranch()` or the equivalent persisted read), not `buildSessionContext()`, live `session.messages`, or recent previews. Include pre-compaction rows and display summaries in place; exclude other branches, housekeeping entries and in-flight model state. Keep legacy JSONL/IDs unchanged; slice by position after filtering. Guarantee page consistency for unchanged history, not a snapshot spanning branch changes. No new persistent index or migration needed.
3. Wire the Python host request in `agent-session.ts` and the daemon-backed controller in `daemon-mode.ts`. Use the existing family identity rules for self, parent, siblings, and direct children before reading any transcript; resolve names only in that scope. For a saved family member, use the authorized durable record read-only. Unknown, ambiguous or unrelated targets expose neither rows nor totals; never fall back to global search or accept a caller-provided file path. Keep current observation/list and public TypeScript SDK surfaces compatible. Prefer existing internal host routing; if a daemon wire change proves necessary, keep it optional and gate on negotiated capability, update schema/compatibility maps, test both old/new directions and leave startup, Orca and Prime Claw behavior unchanged.
4. Use deterministic offline Python, runtime and daemon fixtures: walk several pages of a branched, compacted history and assert original IDs, indexes and pre-compaction rows exactly once; prove role/family selection and count agree across supported selectors, zero limit and empty results; use unrelated synthetic sessions to verify isolation for both calls. Cover live-host and saved legacy history and show existing callers still work. Run the changed suites and project checks with targeted regression controls. Document the Python behavior and limits in the RLM runtime guide and add a changelog fragment. No TUI feature, release or activation.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Implemented Python rlm.session.messages/count with typed rows, role globs/tuples and existing family selectors. The internal host bridge projects SessionManager.getBranch(), preserving pre-compaction messages and entry IDs with filtered indexes; count shares the page filter. Daemon selection authorizes self/parent/siblings/direct children before reading; saved family transcripts use openReadOnly without repair, rewriting, or runtime hydration. Existing observation/list APIs and daemon wire/startup are unchanged; non-daemon hosts without a family controller support self only.

Validation (2026-12-07): npm run check passed, including test-policy, typecheck, installer, push-guard (31 cases), and browser smoke. From packages/coding-agent: npx tsx /Users/jlanders/code/prime-agent/node_modules/vitest/dist/cli.js --run test/session-transcript.test.ts test/session-manager/file-operations.test.ts test/suite/agent-session-observe.test.ts passed 77 tests; --run test/daemon-mode.test.ts passed all 131 tests (root RLM_DEPTH=0). Transcript and observe focused suites passed shuffled seeds 22 and 103 (12 tests each); daemon PAPI-22 tests passed both seeds. From prime-agent-runtime: uv run python -m unittest discover -s test -p test_subagent_registry.py -v passed 35 tests. The shared installed Vitest CLI was used because this worktree has no root node_modules.

Regression controls: disabling transcript projection failed both paging and live-host tests; changing read-only loader to persist=true failed the legacy-byte preservation test; empty daemon results failed both added daemon tests; Python limit=0 forwarding failed the default-limit test. All controls were restored before final passing runs. Initial child full daemon run failed 4 tests: two captured concurrent projection mutation, two inherited RLM_DEPTH=1 and failed root-depth/family expectations. The child confirmed that environment; the complete root rerun passed 131/131. Initial repository check fixture type/style errors were fixed before the clean final check.

Acceptance evidence: session-transcript.test.ts and daemon-mode.test.ts assert ordered IDs/indexes across pages, pre-compaction inclusion and excluded branches/housekeeping. Role filtering/count/zero-limit agreement and self/parent/sibling/child/saved selectors are covered. Daemon tests reject unknown, ambiguous and unrelated selectors for pages and counts, with no runtime hydration. Legacy saved bytes remain unchanged. Documentation: packages/coding-agent/docs/rlm-runtime.md, Transcript Pages and Counts. No merge, release, runtime activation, or lifecycle status change performed.

Compatibility revision for first candidate b73536494e7e47f76a702127f5e5d23b2edfb673 (first review verdict retained; candidate not accepted): Python transcript pages/count now prefer supplied durable session IDs on create-session handles, typed subagent rows and dict roster rows. Existing active/child/string fallbacks and other selector callers remain unchanged; host family authorization is unchanged. Read-only v1/versionless loading projects missing row IDs deterministically from entry positions, reserving existing IDs and resolving generated collisions. Stored IDs and file bytes remain unchanged; only the read-only path prepares the linear chain and compaction references in memory, leaving write-side migration untouched. Runtime documentation explains both behaviors.

Offline regression evidence: routing table exercises both pages and count for distinct durable/active/child IDs, completed saved-only rows, roster key spellings, missing/blank/invalid dict durable IDs, and old fallbacks. Saved-history tests open a fresh read-only manager for each page/count, compare full results across pages and negative starts, check filtered indexes/counts, repeated identical messages, supplied-ID collisions, compaction references and byte preservation for v1 and versionless fixtures. No live probes, exploit development, global lookup, new persistence, wire or lifecycle change.

Validation: npm run check passed (formatter adjusted one test file; test-policy, typecheck, installer, push-guard 31 cases and browser smoke passed). Modified Python file: uv run python -m unittest discover -s test -p test_subagent_registry.py -v passed 35 tests. Focused TypeScript session-manager/file-operations, session-transcript and suite/agent-session-observe suites passed 79 tests. Isolated negative controls: removing the read-only preparation block failed both new legacy paging cases; restoring the baseline Python transcript selector failed 12 durable-selector subcases. Both production changes were restored before positive suites. No controls overlapped another test suite. Full root daemon-mode suite passed all 131 tests, including family saved reads and unrelated-session rejection (RLM_DEPTH=0). The three focused TypeScript suites also passed 79 tests each with shuffle seeds 22 and 103, with no failed positive attempts. No native task edits or code publication were performed for this revision before the evidence checkpoint.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Revised the unaccepted first candidate to prefer durable transcript session selectors and keep read-only legacy row identities stable across unchanged saved-history reads. Existing selector fallbacks, family authorization, stored IDs/bytes and write-side migration remain unchanged. Offline regressions and repository checks validate the revision; first review verdict is retained. The Root-reviewed commit e5c4410a5555fec75e1410d86511af48abe0cbdc was merged into canonical main by ordinary fast-forward, and the published main ref was directly verified. No release or runtime activation was performed.
<!-- SECTION:FINAL_SUMMARY:END -->
