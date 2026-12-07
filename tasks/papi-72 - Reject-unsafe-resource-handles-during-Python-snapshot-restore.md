---
id: PAPI-72
title: Reject unsafe resource handles during Python snapshot restore
status: Done
assignee: []
created_date: '2026-12-06T17:03:00Z'
updated_date: '2026-12-07T15:43:00Z'
labels: []
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/pull/3346
documentation:
  - docs/product-contract.md
priority: high
type: bug
ordinal: 72000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
## Outcome
Prevent saved Python resource handles from corrupting a restored kernel’s descriptors or being misleadingly accepted as safe snapshot bindings.

## Released .0 evidence
Upstream #3346 first ships in v0.10.0 at 672085e883c25a8a5f10c77ad8e5d3fb38dd6584. Exact Pi source169f689b6e147b66cd84ddc911907d4c29b3ccf3 plus bounded repaird33d0444e5889310ce6119f0073adee593af265e omits guarded resource reconstruction. In a disposable child kernel only, a crafted saved raw descriptor matching that child’s self-pipe fd13 is accepted; restore reports boom/keep restored with no failures. Subsequent keep+1 emits no events, hits a 2s failure-only bound, and leaves the child hung until the fixture kills/reaps it. No live or shared descriptors were touched. Evidence: /tmp/papi-1-released-fix-audit-20261205/raw-fd-restore-reproduction.json and reproduce-raw-fd-restore.py.

Distinct snapshot-only subcase: an off-cell thread creates and awaits bash("printf done-h1"); snapshot wrongly saves h1 and nested hs instead of reporting unsupported process handles. Evidence bash-handle-snapshot-reproduction.json. No restore was attempted in that subcase; do not infer its liveness result from the snapshot observation.

## Scope and coordination
Use one existing repl.py implementor coordinated with PAPI-70 to avoid overlapping source writers. Keep named-file truncation and raw-fd liveness/process-handle observations distinct in regression evidence and task outcomes even if a minimal shared guard addresses them. Preserve safe supported handle restore, ordinary bindings and actionable failure/skip reporting. Never silently remove intentional functionality or claim successful reconstruction of unsupported live resources. No generalized serializer redesign. Regression tests must run disposable child processes/resources only, with concrete event readiness, failure-only bounds and finally cleanup; never real operator FDs, live kernel or saved sessions. Prove red without protection then green with protection in existing suite; run modified suites directly and required checks under docs/product-contract.md, preserving .9.8 extensions/Orca/Prime Claw/Python-first/state compatibility. Scope is this released .0 bug, not all later upstream kernel changes. Isolate on .0 release lineage, no moving-main sweep, install/activation/restart or publication. Overseer explicitly authorized repair before .3 release; parent owns separate exact-candidate review/integration.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A disposable child-kernel regression reproduces raw-descriptor restore false success and subsequent liveness failure without the guard, then proves rejection/reporting and working next execution with the guard; all processes and descriptors are closed in finally.
- [x] #2 Off-cell completed bash process handles, including nested handles, are not falsely saved/restored as safe bindings; unsupported handles have truthful actionable reporting, without inferring a restore outcome from snapshot-only evidence.
- [x] #3 Ordinary safe bindings and supported handle behavior stay correct; named-file data-loss protection is covered distinctly under PAPI-70, modified tests and required checks pass, and combined exact-source review records both evidence sets.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Use the existing exact-base isolated PAPI-70 checkout and its single repl.py writer. Inspect snapshot serialization and both record-format and legacy restore entry paths; keep PAPI-70 named-file evidence distinct.
2. Add disposable-child regressions in the existing test_repl.py suite for a raw-fd reconstructor targeting only the child kernel self-pipe, truthful rejection and next-cell execution. Add off-cell completed bash-handle direct/nested snapshot cases with explicit thread/process completion and finally cleanup. Retain first red evidence against unchanged behavior; snapshot-only evidence makes no restore claim.
3. Apply the smallest justified snapshot/restore resource guard, covering nested bindings and existing saved payloads. Reject unsafe descriptor/process-handle reconstruction before effects with actionable per-binding failure/skip reporting; preserve ordinary bindings and supported named-file behavior. A restore-local unpickler and snapshot-local serializer guard are candidate techniques, not requirements.
4. Run modified runtime tests directly, relevant regression checks, npm run check and npm run check:test-policy, retaining first failures and green evidence. Add the coding-agent changelog fragment and record compatibility limits.
5. Publish exact-source evidence for both tasks and parent independent review/integration. Do not mark Done, merge, change release identity, activate, install or restart.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Maintenance reconciliation (historical evidence; no tests rerun): resource-only candidate 7b575c68dc0fd6cb5cd0dd18b13a682bda8f526c was integrated by merge 8119ff0ed07e0dda1fba42786f5857046f821a49. /tmp/papi-72-only-implementation-evidence/PROTOCOL-REPORT.md records final-source validation: 126 runtime tests, 29 focused tests under each of seeds 17/41/103, npm run check and check:test-policy passed historically. These are reported historical results, not fresh maintenance executions. Earlier d80 candidate and PAUSED checkpoint are superseded historical evidence, not the integrated review target.

PAPI-70 named-file data-loss protection is separate from this resource-only correction. Older combined-scope wording in AC #3 remains unresolved here; this note does not amend or accept any AC. Status remains In Progress with all three ACs unchecked. Integration and focused evidence do not establish whole-release qualification, current PAPI-80/0.10.1 qualification, release publication or runtime activation.

Current parent acceptance disposition: Root reviewed the complete task and retained initial/final reports, the coordinator semantic acceptance at 2026-12-06T18:45:54.585Z, independent review CLEAR and published integration records. Root accepts AC1-3 for integrated resource-only candidate 7b575c68dc0fd6cb5cd0dd18b13a682bda8f526c via 8119ff0ed07e0dda1fba42786f5857046f821a49. AC3 is satisfied by the integrated reviewed safe-binding evidence with named-file protection covered distinctly under separately Done PAPI-70; no P70 behavior is added to the resource-only scope. This current disposition supersedes the earlier unresolved maintenance assessment without deleting its history. Historical test/check results were not rerun. This closes the source task only; it does not establish current 0.10.1 whole qualification, release publication or runtime activation.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Completed the reviewed resource-only raw-descriptor/BashHandle snapshot and restore correction at 7b575c68dc0fd6cb5cd0dd18b13a682bda8f526c, integrated via 8119ff0ed07e0dda1fba42786f5857046f821a49. Root accepted all three ACs from retained red/green, safe-binding and integration evidence; PAPI-70 named-file protection remains separate. No tests rerun or current whole-release qualification claimed.
<!-- SECTION:FINAL_SUMMARY:END -->
