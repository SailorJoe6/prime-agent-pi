---
id: PAPI-178
title: Verify compaction row identity and queued branch routing
status: In Progress
assignee: []
created_date: '2026-12-07T17:26:00Z'
updated_date: '2026-12-10T04:17:00Z'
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
- [x] #3 Record exact source/fixture evidence and classify already safe, architecture-specific N/A, or demonstrated defect with finite separately reviewable repair scope; do not implement based on source resemblance alone.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Pin Pi main `47eb52aa3229c37cf2559e9c05d15662df478fe1` (tree `eac4d49130109fa9f9a8745270ad6066b1902deb`) and upstream v0.10.2 `ea9d9602ec0938d9e454e8963107cd85af1565c6` / #3643 `7e3117ba85718ff618d104dd828f92cfa6d20640`. Verify offline in the separately coordinated direct checkout using disposable synthetic sessions and the existing faux-provider harness. Use the upstream race tests and PAPI-15/16/22 as leads, not Pi behavioral proof.
2. Verify once-only rows across a real compaction and queued turn. Use the existing `session_before_compact`/deferred and faux turn seams, plus the `InteractiveMode` status harness with its real `compaction_end` rebuild (`getSessionContext` → `renderSessionContext`). Gate the refresh at the context-response boundary and deliver a real queued-turn event around it; test the relevant before/after ordering without sleeps. Record persisted entry IDs/parents and actual visible row counts/order before compaction, after rebuild and after the queued turn. Include a rename and a durable refinement notice, and two distinct same-text rows where useful: identify rows by durable IDs or traceable fixture provenance, not by text deduplication. Check metadata-only `session_info` separately from visible rename notices. Use `readSessionTranscript` and the persisted branch as identity controls, not substitutes for the UI; qualify intentional compacted-context omissions separately. If a row order cannot be driven through existing seams, report that precise gap.
3. Verify steer and follow-up separately across deferred real `navigateTree` and `AgentSessionRuntime.fork`. Use `session_before_tree`/`session_before_fork` and, if needed, an existing replacement lifecycle seam; start with distinct source and target branches and use the real connection/admission path (including the daemon route for `resumeIfIdle`, if needed). Submit uniquely keyed prompts after confirmed barrier entry; observe admission or pending disposition separately from provider dispatch. Before barrier release require no matching provider request, turn start or branch append. After actual leaf/context commit or fork replacement, record destination session/file, branch ancestry and delivered payload from the faux request and persisted entries; require exactly one delivery, target-only context, and no write to the old branch/file. Check both before-hook and replacement routing where exercised; do not wrap fork in a fixture-owned pause or replace dispatch/routing with a mock that enforces the desired result. If an applicable path rejects, drops, dispatches early or routes to source, record the result and exact point instead of assuming safety from the navigation fence. Distinguish in-process, daemon command and physical transport coverage.
4. Run each changed test file directly via package Vitest, relevant neighboring compaction/queue/runtime/transcript/interactive suites, finite shuffled ordering runs, test policy, and the restored checkout check. Use bounded fixture sensitivity controls for duplicate row, early or wrong destination where feasible; label what the controls actually test. Retain pins, exact fixture source/diffs and hashes, commands, logs, event and branch witnesses and limits before restoring verification-only edits. Report per criterion: demonstrated safe behavior, genuine source-backed architecture-specific N/A, insufficient evidence, or demonstrated defect with a bounded separately reviewable repair proposal. No production repair, protocol/schema or compatibility change, live calls, or release work.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Reviewed offline at Pi `47eb52aa3229c37cf2559e9c05d15662df478fe1` for upstream v0.10.2 #3643. AC1/2 remain unmet. `navigateTree` was safe in the observed steer and follow-up cases: no dispatch or queued-row append while held, then one request and one target-parented row after commit, with source context absent and source branch unchanged. Corrected queue suite: 66 passed, 2 existing skips, also in two opposite mode orders; policy passed. The original digest-expectation failure is retained. The omitted-steer control tests fixture sensitivity only.

Direct runtime fork: both inputs persisted to the source while the before-fork hook was held, with zero provider calls at that checkpoint. After release, each dispatched once with source-only context before replacement bound; the destination lacked the queued prompt (41 passed, 2 failed). Scope a separate fix to holding input across fork and routing it once to the resulting session, with cancellation/error preserving work. Daemon and extension callers were traced in source only; replacement-phase arrivals and transport were not tested.

Manual compaction UI: early context capture rendered the queued row once. A late snapshot rendered it once, then the buffered real event rendered it again for the same durable row and single request (52 passed, 1 failed). Distinct same-text IDs and ordered rename and seeded refinement outcome rows were preserved. Scope a separate fix to snapshot/event reconciliation by row identity or event boundary, not text. The fixture deferred context capture; stock in-process capture is synchronous at invocation. No refinement execution, daemon transport, physical paint or automatic-threshold coverage claimed. No repair performed.

AC3: independently reviewed the five retained evidence manifests (SHA-256 prefixes `b3695ec2`, `769b71d1`, `e242a2be`, `b22dc74d`, `e602ba10`) and 33 artifacts without rerunning; see `papi178-independent-review.md` for full hashes and source/fixture references. The baseline remains 219 passed, 2 failed, 4 existing skips; runtime usage was not logged, so the threshold input mismatch is source-consistent, not measured causation. Correction to historical attribution: `3d44c7d32d142efc39134cc469f132907be44cd4` uses 12k/12k/16k; final public `8c05c7f93ec2fbee207ab069ba97eff64b726ebb` uses 12k/12k/14k, both with the same usage bounds (10k–19k, 10k–19k, 15k–20k). The 80k/20% continuation fixture is separate. Original evidence remains unchanged.
<!-- SECTION:NOTES:END -->
