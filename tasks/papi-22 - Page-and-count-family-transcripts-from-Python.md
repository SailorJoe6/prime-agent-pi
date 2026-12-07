---
id: PAPI-22
title: Page and count family transcripts from Python
status: In Planning
assignee: []
created_date: '2026-11-22T22:18:00Z'
updated_date: '2026-12-07T10:50:00Z'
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
type: feature
ordinal: 22000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
v0.10.3 paged family transcript reads and counts, runtime + daemon active-branch transcript. Live observation/list are not a paged history API; no global session search. Preserve existing Python callers, session IDs and legacy records; negotiate optional daemon features.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Multiple pages include numbered pre-compaction messages without duplicates.
- [ ] #2 Family selection/role filter and count agree for matching rows.
- [ ] #3 Unrelated session returns no data.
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
