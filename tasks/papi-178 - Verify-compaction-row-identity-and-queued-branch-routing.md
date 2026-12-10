---
id: PAPI-178
title: Verify compaction row identity and queued branch routing
status: In Progress
assignee: []
created_date: '2026-12-07T17:26:00Z'
updated_date: '2026-12-10T02:40:00Z'
labels: []
milestone: m-2
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.2
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/ea9d9602ec0938d9e454e8963107cd85af1565c6/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/7e3117ba85718ff618d104dd828f92cfa6d20640
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/agent-session.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/session-manager.ts
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 178000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable v0.10.2. Outcome: Rows around compaction appear once and steer/follow-up queued during navigate/fork is dispatched to the resulting branch after navigation completes. Pi analogue at e5c4410a5555fec75e1410d86511af48abe0cbdc: packages/coding-agent/src/core/agent-session.ts, packages/coding-agent/src/core/session-manager.ts. Evidence limit: PAPI-15/16 compaction prompts and PAPI-22 transcript projection do not by themselves prove mutation/dispatch ordering. Read-only intake; no reproduction/test execution or confirmed Pi defect is claimed. Preserve documented extensibility, Python callers, state, selected provider/account and existing live task ownership.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Rows around compaction appear once and steer/follow-up queued during navigate/fork is dispatched to the resulting branch after navigation completes.
- [ ] #2 Deferred compact/navigation fixtures preserve queued prompt, rename/refinement row identity and exact branch destination without duplicates or prematurely dispatching work.
- [ ] #3 Record exact source/fixture evidence and classify already safe, architecture-specific N/A, or demonstrated defect with finite separately reviewable repair scope; do not implement based on source resemblance alone.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Pin Pi main `47eb52aa3229c37cf2559e9c05d15662df478fe1` (tree `eac4d49130109fa9f9a8745270ad6066b1902deb`) and upstream v0.10.2 `ea9d9602ec0938d9e454e8963107cd85af1565c6` / #3643 `7e3117ba85718ff618d104dd828f92cfa6d20640`. Verify offline in the separately coordinated direct checkout using disposable synthetic sessions and the existing faux-provider harness. Use the upstream race tests and PAPI-15/16/22 as leads, not Pi behavioral proof.
2. Verify once-only rows across a real compaction and queued turn. Use the existing `session_before_compact`/deferred and faux turn seams, plus the `InteractiveMode` status harness with its real `compaction_end` rebuild (`getSessionContext` → `renderSessionContext`). Gate the refresh at the context-response boundary and deliver a real queued-turn event around it; test the relevant before/after ordering without sleeps. Record persisted entry IDs/parents and actual visible row counts/order before compaction, after rebuild and after the queued turn. Include a rename and a durable refinement notice, and two distinct same-text rows where useful: identify rows by durable IDs or traceable fixture provenance, not by text deduplication. Check metadata-only `session_info` separately from visible rename notices. Use `readSessionTranscript` and the persisted branch as identity controls, not substitutes for the UI; qualify intentional compacted-context omissions separately. If a row order cannot be driven through existing seams, report that precise gap.
3. Verify steer and follow-up separately across deferred real `navigateTree` and `AgentSessionRuntime.fork`. Use `session_before_tree`/`session_before_fork` and, if needed, an existing replacement lifecycle seam; start with distinct source and target branches and use the real connection/admission path (including the daemon route for `resumeIfIdle`, if needed). Submit uniquely keyed prompts after confirmed barrier entry; observe admission or pending disposition separately from provider dispatch. Before barrier release require no matching provider request, turn start or branch append. After actual leaf/context commit or fork replacement, record destination session/file, branch ancestry and delivered payload from the faux request and persisted entries; require exactly one delivery, target-only context, and no write to the old branch/file. Check both before-hook and replacement routing where exercised; do not wrap fork in a fixture-owned pause or replace dispatch/routing with a mock that enforces the desired result. If an applicable path rejects, drops, dispatches early or routes to source, record the result and exact point instead of assuming safety from the navigation fence. Distinguish in-process, daemon command and physical transport coverage.
4. Run each changed test file directly via package Vitest, relevant neighboring compaction/queue/runtime/transcript/interactive suites, finite shuffled ordering runs, test policy, and the restored checkout check. Use bounded fixture sensitivity controls for duplicate row, early or wrong destination where feasible; label what the controls actually test. Retain pins, exact fixture source/diffs and hashes, commands, logs, event and branch witnesses and limits before restoring verification-only edits. Report per criterion: demonstrated safe behavior, genuine source-backed architecture-specific N/A, insufficient evidence, or demonstrated defect with a bounded separately reviewable repair proposal. No production repair, protocol/schema or compatibility change, live calls, or release work.
<!-- SECTION:PLAN:END -->
