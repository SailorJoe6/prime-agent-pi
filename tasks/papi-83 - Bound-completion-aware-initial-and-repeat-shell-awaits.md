---
id: PAPI-83
title: Bound completion-aware initial and repeat shell awaits
status: In Progress
assignee: []
created_date: '2026-12-07T17:10:00Z'
updated_date: '2026-12-09T10:13:00Z'
labels: []
milestone: m-3
dependencies:
  - PAPI-24
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.3
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/efb25e2be62507f8a13a157545d031da213abac9/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/98bf740b001b04e26c15540066bd633f785a07e8
  - PAPI-24
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/prime-agent-runtime/src/rlm/bash.py
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: feature
ordinal: 83000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable v0.10.3 #3828. Done PAPI-24 currently has m-3 metadata but explicitly implements the v0.10.1 opt-in yield_after contract and defers the one-second/repeat-await outcome to separate tracking. No separate task exists. Preserve its Done evidence and legacy Python callers; adapt the later behavior through a compatible selected path rather than mechanically removing yield_after.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 On the supported completion-aware path, a still-running initial await returns within the one-second bound with output so far and the same live handle.
- [ ] #2 Repeated await of that live handle also yields within the bound and final completion remains obtainable without duplicate owner notices.
- [ ] #3 Legacy completion-waiting callers, unavailable-notifier fallback and cancellation retain their supported behavior; any unavoidable public compatibility conflict is brought to Joe.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Bring the released v0.10.3 #3828 one-second wait policy to a compatible, explicitly selectable completion-aware mode for ordinary `bash` commands. Prefer an additive keyword-only `completion_aware=True` on the existing function: it selects a one-second default when no numeric `yield_after` is supplied. Keep existing calls (including omitted or `None` without the new mode) completion-waiting. Numeric `yield_after` retains its precedence, validation and cap on first and repeat awaits. Do not change persistent-shell behavior.
2. Store the selected bound on the same ordinary handle and reuse the existing first/repeat await path and creating-cell notifier eligibility checks. If the host/loop cannot support the notice, continue to wait for completion. Return the final `BashResult` when ready; otherwise return the usual running snapshot with partial output and the identical handle. Preserve owned kill versus background detach, final collection, and owner-only completion/consumption behavior. No new transport, retry or cell timeout.
3. Extend the existing offline REPL command-gate and deadline controls to prove the one-second default for initial and repeat pending waits, including across cells, and completion before the deadline. Assert partial output and identity, final output/exit, and one owner notice unless consumed in time. Keep controls for numeric overrides, legacy omitted/None, unwired and temporary-loop fallback, and cancellation before/after release. Show the focused new test fails on the old behavior and run affected runtime and host checks offline without fixed readiness sleeps or provider traffic. Update shell help/docs and changelog with the selected path, preserving usable legacy guidance for older runtimes.
<!-- SECTION:PLAN:END -->
