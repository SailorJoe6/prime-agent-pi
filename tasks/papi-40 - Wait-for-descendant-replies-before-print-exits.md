---
id: PAPI-40
title: Wait for descendant replies before print exits
status: In Progress
assignee: []
created_date: '2026-11-22T22:19:00Z'
updated_date: '2026-12-06T04:32:00Z'
labels: []
milestone: m-1
dependencies: []
references:
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/8aac8692456c00c01d4e53e60e6d3347a3506559/crates/pa-cli/tests/print_inline_subagents_e2e.rs
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/6cd28f90e2391441850485c94b3ff099f579ef7a/packages/coding-agent/src/modes/headless-completion.ts
documentation:
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/dfba53a40c277c8341930024b014ffbdaf7e1e68/docs/upstream-feature-inventory.md#daemon-terminal-packaging-and-accounting-findings
type: feature
ordinal: 40000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
v0.10.1 print-mode fixtures. Print + existing headless descendant wait. Preserve daemon integration, output formats/depth limits; Rust daemonless execution is not required. Not TASK-2 orphan settlement.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Two children completing after parent idle both contribute to the printed final answer.
- [ ] #2 A retasked child’s second reply or a child woken by bash completion reaches the parent before print exits.
- [ ] #3 Childless print completes normally.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Reproduce the early exit at the print boundary. Adapt the pinned v0.10.1 fixtures using Pi’s scripted provider and real session machinery. Use explicit events to hold two children until the root’s initial turn is idle, then release them separately. Each child supplies a distinct marker; the scripted parent must derive its answer from markers actually received, not return prewritten combined text. Assert final text and successful exit; a root-idle-only wait must fail the late-reply case.
2. Use the existing RLM quiescence option from the common print completion path before reading the final answer, unsubscribing, or disposing the connection. Check in-process and daemon-backed print entrypoints, including the daemon’s existing capability guard; do not introduce a new command, force daemonless execution, or silently present a premature answer as settled on an unsupported daemon. Reuse the session barrier’s descendant/parent drain and change it only if the fixture exposes a gap in scope. Preserve text output, streamed JSON, signal/error handling, and RLM depth limits. No TASK-2 orphan settlement or changes to other modes.
3. Exercise a settled child retasked by the parent: hold the second reply past the retasking turn and require it in the final result. If the background-bash wake is the chosen AC2 fixture instead, hold a child’s shell completion until the parent is idle and require the resulting reply before exit. Confirm childless print returns its ordinary result without waiting for unrelated daemon work. Cover the daemon-supported path through the real connection/request boundary and check the preserved JSON stream and depth gate. Use isolated fixtures, failure-only timeouts, and no live provider or shared-service changes. Run affected test files directly with multiple shuffle seeds, npm run check, and npm run check:test-policy; retain negative-control evidence and add a coding-agent changelog fragment for the user-visible fix.
<!-- SECTION:PLAN:END -->
