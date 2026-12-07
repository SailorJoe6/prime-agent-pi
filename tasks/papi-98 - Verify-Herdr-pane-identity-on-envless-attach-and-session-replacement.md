---
id: PAPI-98
title: Verify Herdr pane identity on envless attach and session replacement
status: In Design
assignee: []
created_date: '2026-12-07T17:14:00Z'
updated_date: '2026-12-07T17:15:00Z'
labels: []
milestone: m-0
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.0
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/ef33d2c15aed4a089f115f709a9fc5bdd2126ec6
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/extensions/builtin/herdr-agent-state.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/modes/daemon/daemon-mode.ts
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/763094e1b6a7c17450ee8399b06cda1853847ca5/crates/pa-daemon/src/herdr.rs
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 98000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream v0.10.0, #3261 (ef33d2c15aed4a089f115f709a9fc5bdd2126ec6). Pi e5c4410a already has the built-in Herdr reporter with per-factory payload environment capture, child suppression, retry/debounce and release behavior; it is not a missing integration. But the factory returns a no-op when no pane environment is present, while daemon adoptClientEnv only updates the stored client environment. Source inspection does not establish attach-time reporter creation, absence of daemon-boot-pane leakage, or correct replacement generation. The historical inventory explicitly leaves envless attach unresolved. Determine these exact supported lifecycle outcomes without replacing the plugin architecture or assuming Rust process topology.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Disposable fake-pane fixtures establish that each session reports only its admitted pane identity, never an unrelated daemon startup pane; envless sessions remain silent until legitimate pane adoption.
- [ ] #2 Attach adoption, replacement, retry, child suppression and final release preserve current pane ownership and monotonic reports; stale generations cannot release or overwrite a successor.
- [ ] #3 Record exact safe evidence or a finite reproduced repair specification for each failed boundary; no real Herdr panes, user sessions or runtime activation.
- [ ] #4 A failed report send does not consume publication deduplication: after the legitimate target recovers, the same unchanged state can be reported without requiring a different intervening state.
<!-- AC:END -->
