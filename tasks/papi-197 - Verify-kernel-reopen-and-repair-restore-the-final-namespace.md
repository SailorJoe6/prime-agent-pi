---
id: PAPI-197
title: Verify kernel reopen and repair restore the final namespace
status: In Progress
assignee: []
created_date: '2026-12-07T17:27:00Z'
updated_date: '2026-12-16T09:11:00Z'
labels: []
milestone: m-3
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.3
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/efb25e2be62507f8a13a157545d031da213abac9/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/202afe2fcc666c0e67c6285762d27fb3d1ea4e1b
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/f836ab2a5f4136bc39b82f4ebbeece98e617d8b3
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/tools/ipython.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/kernel/repl-manager.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/modes/rpc/rpc-mode.ts
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 197000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable v0.10.3. Outcome: Same-file RPC reopen waits for the replaced kernel snapshot, and a failed discard/rebootstrap can be retried with runtime and selected skill bindings restored. Pi analogue at e5c4410a5555fec75e1410d86511af48abe0cbdc: packages/coding-agent/src/core/tools/ipython.ts, packages/coding-agent/src/core/kernel/repl-manager.ts, packages/coding-agent/src/modes/rpc/rpc-mode.ts. Evidence limit: Pi source has a readyGate and memo clearing; exact cross-path snapshot-before-restore and failed-repair reuse remain unexercised, so these are not established defects. Read-only intake; no reproduction/test execution or confirmed Pi defect is claimed. Preserve documented extensibility, Python callers, state, selected provider/account and existing live task ownership.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Same-file RPC reopen waits for the replaced kernel snapshot, and a failed discard/rebootstrap can be retried with runtime and selected skill bindings restored.
- [ ] #2 Deferred final snapshot/reopen plus failed-repair-then-success fixtures preserve last variable values and usable rlm/bash/skill bindings without starting a bare or permanently memoized failed kernel.
- [ ] #3 Record exact source/fixture evidence and classify already safe, architecture-specific N/A, or demonstrated defect with finite separately reviewable repair scope; do not implement based on source resemblance alone.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Planning only. No fixture execution, production repair, Episode allocation, host repair, activation or release is authorized by this plan. Follow docs/product-contract.md and retain the original Description and all three unchecked acceptance criteria.

1. Reconcile the implementation baseline with source 0de0712014683e950e752dc0a9aac86f008194ef. The existing teardown/readyGate, snapshot-before-bootstrap and rejected-start memo clearing support part of the outcome; provisioner gating and fake-bootstrap tests do not prove either complete cross-path outcome. The earlier protocol-corruption result predates the P201 manager changes. No defect is established.
2. After separate execution authorization, extend the existing RPC/session-runtime owning suite using its harness and faux provider, with the real provisioner/kernel path. Start one ACTIVE session with a saved session file, set a variable, then change it immediately before reopening that SAME file over RPC. Hold the replaced kernel's final snapshot with an explicit event/deferred gate. Observe that replacement restore/read cannot begin before release; release the gate, await concrete completion and read the latest pre-close value. Do not substitute a new-file resume or a sleep-based readiness test.
3. Extend the existing repair/protocol-corruption owning suite around a known VALID saved snapshot. Inject one fixture-only repair/rebootstrap failure without corrupting or discarding that snapshot; record the failure, remove the injected failure and retry through the existing repair interface. Read the last saved variable and exercise the restored actual RLM host binding through an offline host operation, a real Bash command/result, and a selected local Python skill call. Verify usable returned results and correct selected skill source, not object presence or a fake boot marker. Do not require retry of a suspect/corrupt snapshot or assume a production cause.
4. Keep both fixtures offline, disposable and self-contained. Use the existing owning suites/native interfaces, unique private state paths and event-driven ordering; close kernels, child processes, sockets and other fixture-owned resources in finally. No paid API, live provider/account fallback, live owner state, P200 resources, P192 fourth runtime grant, P199 bypass, new public API or platform fleet is part of this work. Preserve Python callers, extensibility, saved state and selected provider/account.
5. For each added/changed test, prove it fails when the covered ordering or restoration behavior is temporarily broken, then restore production bytes. Run each modified file directly from packages/coding-agent with the documented tsx/vitest command; repeat the focused concurrency/order suite with multiple shuffle seeds, stopping on first failure. Run npm run check with full output and npm run check:test-policy after code/test changes. Record source, fixtures, actual commands/results and coverage limits in this task's native notes. Classify any failure as fixture/environment/established behavior/actual defect before proposing a finite separately reviewable production repair; resemblance alone is not repair scope. Update user documentation/changelog only if a subsequently authorized repair changes documented behavior.

Proposed future placement and whole-phase capacity (estimates, not allocation or execution approval): use this Builder's existing papi-316-accepted-main-candidate checkout and owned locked prime-agent-runtime/.venv (CPython 3.12.11, lock SHA256 9f1c9bd7c6597a9ebe78d1be524853fbfd70842800b63cfc5894c19591dc5457). Read-only inspection found the interpreter/config/lock and editable runtime source still at the Builder path; no interpreter, imports or fixtures were run now. This is a plausible DIRECT feature-work placement without another Episode or dependency installation, subject to separately authorized feature-branch work preserving the integration branch commit, current resource ownership and environment route. Do not retarget another owner's environment. The old listener/profile failures remain evidence: runtime viability is not freshly proven and no host repair or permission widening is authorized. If this route cannot host the two fixtures, stop and report the exact isolated-placement/capacity need rather than silently allocating or borrowing resources.

Retain every old hold/high-water/missing-root charge. Planning/report forecast is 1 MiB beyond held controls 113489280: 114537856/117440512 bytes. Propose an ADDITIONAL whole future-fixture allowance of 2 MiB controls (both direct runs, negative controls, shuffled runs, checks, native reporting and publication), 128 MiB tooling/runtime scratch (both sequential cases, temporary snapshots/skill inputs, sockets, caches and allocation margin), and 8 MiB source/Git/test growth. Combined estimates: controls 116635008/117440512; tooling 2127583048/2147483648 from retained 1993365320; source 8591863264/8992587776 from full aggregate 8583474656 with other forecasts held. Keep the 128 MiB host-free reserve (planning observation: 52532051968 bytes free). These are unmeasured future bounds, not credits from closed tasks; remeasure and fit the whole phase before any authorized allocation, stop on overrun or a missing prerequisite, and obtain an explicit revised placement/bound if needed. No copied evidence packet or separate receipt store is proposed.

Planning publication changes only this Implementation Plan and canonical In Planning status. Preserve all original fields/history and live ownership; no AC is checked and no Ready/Done status is claimed. Root reviews the published plan before separately deciding whether to authorize either fixture or any implementation.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-12-16: Root pi-parity-overseer explicitly authorized only PAPI-197's two planned offline verification fixtures, DIRECT in this Builder's existing /Users/jlanders/worktrees/prime-agent/papi-316-accepted-main-candidate checkout and owned locked prime-agent-runtime/.venv. Created the selected feature branch papi-197-two-offline-verification-fixtures from exact current main 0de0712014683e950e752dc0a9aac86f008194ef; original integration branch ref remains at that commit. Fresh tracked/index state was clean, no pending Git operation, no PAPI-197 or conflicting worktree Episode binding. No Episode/owner entry/new actor/workspace was allocated.

Fresh whole-phase fit with all old holds/high-water/missing-root charges and other forecasts retained: planning full forecast114537856 plus full2MiB controls=116635008/117440512; tooling retained1993365320 plus128MiB=2127583048/2147483648; source aggregate8583474656 plus8MiB=8591863264/8992587776; host free53872316416 with128MiB reserve. No closed-task credit. Existing CPython3.12.11 interpreter symlink/config and editable runtime source route point to this Builder's owned installation; lockSHA2569f1c9bd7c6597a9ebe78d1be524853fbfd70842800b63cfc5894c19591dc5457 unchanged. This is filesystem/routetype proof, not a new runtime/IPC success claim. Use only existing approved private scratch/IPC-loopback allowances; an unavailable interpreter/IPC prerequisite stops the phase, with no install, dependency update, environment/permission/socket/service/timeout repair or isolated fallback.

Only fixture changes and required temporary negative-control break/restore are authorized. Verify ACTIVE same-file RPC reopen with event-deferred final snapshot/latest variable, and VALID-state one repair/rebootstrap failure then removed-fault retry with actual usable RLM host/Bash/selected Python skill results. Existing owning suites/harness/faux provider, unconditional self-contained offline tests, event-driven ordering, unique owned temporary state and finally resource closure. No paid/live provider fallback, permanent production logic/API/lifecycle repair, generic framework, P192 fourth runtime grant, P199 bypass, P200/foreign resources, host repair, main integration/publication, release/activation/restart or owner cleanup. A necessary production completion seam or actual defect requires concrete evidence/proposal and STOP before production change. Native In Progress publication precedes implementation test/source edits. Required direct full-file tests, negative controls with full-byte restore, multiple focused shuffle seeds stopping first failure, full npm check and test-policy, normal hooks and own feature-branch-only nonforce publication remain pending. Original AC stay unchecked; explicit Root candidate/native-evidence review hold forbids Ready/Done promotion now.
<!-- SECTION:NOTES:END -->
