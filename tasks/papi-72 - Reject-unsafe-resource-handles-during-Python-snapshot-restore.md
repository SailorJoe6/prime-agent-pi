---
id: PAPI-72
title: Reject unsafe resource handles during Python snapshot restore
status: In Design
assignee: []
created_date: '2026-12-06T17:03:00Z'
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
- [ ] #1 A disposable child-kernel regression reproduces raw-descriptor restore false success and subsequent liveness failure without the guard, then proves rejection/reporting and working next execution with the guard; all processes and descriptors are closed in finally.
- [ ] #2 Off-cell completed bash process handles, including nested handles, are not falsely saved/restored as safe bindings; unsupported handles have truthful actionable reporting, without inferring a restore outcome from snapshot-only evidence.
- [ ] #3 Ordinary safe bindings and supported handle behavior stay correct; named-file data-loss protection is covered distinctly under PAPI-70, modified tests and required checks pass, and combined exact-source review records both evidence sets.
<!-- AC:END -->
