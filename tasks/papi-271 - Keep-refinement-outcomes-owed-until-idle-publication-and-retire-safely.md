---
id: PAPI-271
title: Keep refinement outcomes owed until idle publication and retire safely
status: In Design
assignee: []
created_date: '2026-12-09T17:13:00Z'
labels: []
milestone: m-9
dependencies:
  - PAPI-139
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.8
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/821925f705ce9f20ac8a9d5a0ff1ec834d89d01c/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/d347a0cd9f371298dce985625dbe840ebe60a132
documentation:
  - doc-5
  - docs/product-contract.md
type: spike
ordinal: 271000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream v0.10.8. Verify refinements cannot outrun flight registration, headless quiescence cannot finish while outcome apply/emission is owed, and confirmed dead/disconnected child deletion retires once. Do not copy upstream retry sleeps or Rust worker model. Follow docs/product-contract.md; preserve public v0.9.8 extensibility, Python-first behavior, settings, credentials, sessions, Orca and Prime Claw. Intake only; no Pi defect reproduction or implementation is claimed.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/coding-agent/src/core/agent-session.ts refinement queue and headless barriers
- packages/coding-agent/src/core/refinement/refinement.ts
- packages/coding-agent/src/modes/daemon/daemon-mode.ts (child host/registry integration lead; requires further tracing)

Deduplication / scope boundary:
- PAPI-90 In Design background apply baseline .4
- PAPI-139 In Design tool-capable refine children .6; this is separate .8 race/settlement assessment
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Event-gated fast-settle and overlapping refinement fixtures preserve every outcome; idle/headless completion waits through apply plus durable notice emission, including abandonment wakeup.
- [ ] #2 A child disconnecting during explicit delete is successful only after verified stop/retirement; refusal remains visible and retryable with ownership retained; no stranded refinement row or lost notification.
<!-- AC:END -->
