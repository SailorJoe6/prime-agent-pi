---
id: PAPI-274
title: Settle token-limited ordinary turns as ACP max_tokens without retry
status: In Design
assignee: []
created_date: '2026-12-09T17:13:00Z'
labels: []
milestone: m-9
dependencies:
  - PAPI-71
  - PAPI-193
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.8
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/821925f705ce9f20ac8a9d5a0ff1ec834d89d01c/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/e9daf7b1b0d17c26e3fcc9626038de9c9c4c9b94
documentation:
  - doc-5
  - docs/product-contract.md
type: bug
ordinal: 274000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream v0.10.8. New .8 policy corrects .3 retry-on-length behavior: ordinary length replies settle once as length/max_tokens, while empty normal-stop replies still receive incomplete-answer recovery. Refinement children must still fail with explicit cutoff reason. Do not overwrite earlier release evidence or protected PAPI-71 work. Follow docs/product-contract.md; preserve public v0.9.8 extensibility, Python-first behavior, settings, credentials, sessions, Orca and Prime Claw. Intake only; no Pi defect reproduction or implementation is claimed.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/coding-agent/src/modes/acp/acp-mode.ts:1004-1154 prompt settlement
- packages/coding-agent/src/core/agent-session.ts incomplete final handling
- packages/coding-agent/src/core/refinement/refinement.ts

Deduplication / scope boundary:
- PAPI-193 Done deliberately records older .3 retry-on-length outcome; needs distinct .8 correction
- PAPI-71 In Progress protected earlier stop propagation; do not widen
- PAPI-191 Done already covers direct refinement cutoff diagnostics; verify child path separately
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Real faux-backed ACP prompt ending in partial-text, thinking-only or empty length response makes one model call and returns max_tokens, not transport error/end_turn.
- [ ] #2 Normal-stop empty answers keep bounded recovery; next model-less command has no stale length state; refinement length remains a precise non-applying failure.
<!-- AC:END -->
