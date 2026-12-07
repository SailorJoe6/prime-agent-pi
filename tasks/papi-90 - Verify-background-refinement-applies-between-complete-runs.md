---
id: PAPI-90
title: Verify background refinement applies between complete runs
status: In Design
assignee: []
created_date: '2026-12-07T17:10:00Z'
labels: []
milestone: m-4
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.4
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/8980e66f2f07762d62a6c1d73b347a4cac5275cc/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/01eb3ce111bf2eda83f7efe77c126410db2c6988
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/agent-session.ts
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 90000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable .4 #3406, 01eb3ce111bf2eda83f7efe77c126410db2c6988. Pi AgentSession already has a background planner and barrier. Verify the observable run-boundary and changed-digest outcome instead of treating background refinement as wholly absent.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 An offline slow-planning fixture proves supported session work is not blocked by refinement planning.
- [ ] #2 Harness edits/notices commit only between complete runs and existing context rows remain unchanged.
- [ ] #3 A resumed session receives an updated digest only when durable harness state changed; record source-safe evidence or a precise observed repair.
<!-- AC:END -->
