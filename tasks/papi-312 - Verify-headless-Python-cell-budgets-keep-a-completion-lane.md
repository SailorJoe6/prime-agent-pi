---
id: PAPI-312
title: Verify headless Python-cell budgets keep a completion lane
status: In Design
assignee: []
created_date: '2026-12-09T17:15:00Z'
labels: []
milestone: m-9
dependencies:
  - PAPI-133
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.8
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/821925f705ce9f20ac8a9d5a0ff1ec834d89d01c/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/3830b648cf548248d56fa7e681f6a09515f67e5b
documentation:
  - doc-5
  - docs/product-contract.md
type: spike
ordinal: 312000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Upstream .8 arms timeout/default 60s in daemonless print exactly when a completion sink/wake exists; overrun backgrounds, does not kill, and a cell-done notice wakes print and holds quiescence until drained. Pi .3 PAPI-27 explicitly targets interrupt/reset, while .6 PAPI-133 targets background-on-wake; keep those immutable scopes and separately map this .8 no-daemon case.

First stable v0.10.8. Follow docs/product-contract.md; preserve all public v0.9.8 extension/TUI APIs, Python callers, existing settings/credentials/sessions, Orca and Prime Claw. This is backlog intake only, not implementation or publication authority. Validate later with offline deterministic fixtures and explicit RED/GREEN evidence; no tests ran in this audit.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/coding-agent/src/core/tools/ipython.ts
- packages/coding-agent/src/core/kernel/repl-manager.ts:execute and hasBackgroundWork
- packages/coding-agent/src/modes/print-mode.ts:121
- packages/coding-agent/src/core/agent-session.ts:8006-8017

Deduplication / scope boundary:
- PAPI-27 In Planning protected earlier interrupt/reset plan
- PAPI-133 .6 detachment foundation
- PAPI-135 .6 cell settlement foundation
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 With a supported headless completion lane an over-budget user cell returns early, keeps running and emits one owner completion wake with its output; explicit disabled budget and non-user bootstrap/state ops retain their contract.
- [ ] #2 A pending detached cell holds print/child settlement until terminal delivery, and no-lane raw embedding never backgrounds a cell whose completion would be lost.
- [ ] #3 Record how .8 policy composes with PAPI-27/PAPI-133 and public ipython/default timing; do not silently replace legacy interrupts or require daemonless Rust architecture.
<!-- AC:END -->
