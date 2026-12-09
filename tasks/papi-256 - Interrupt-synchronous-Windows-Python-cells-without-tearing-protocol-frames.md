---
id: PAPI-256
title: Interrupt synchronous Windows Python cells without tearing protocol frames
status: In Design
assignee: []
created_date: '2026-12-09T17:11:00Z'
labels: []
milestone: m-9
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.8
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/821925f705ce9f20ac8a9d5a0ff1ec834d89d01c/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/f443a0c3c8e9b1f3a32b6e389aa4707e95ce6d26
documentation:
  - doc-5
  - docs/product-contract.md
type: bug
ordinal: 256000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Pi fallback without pthread_kill only queues task cancellation, so synchronous cells/finishing repr cannot be interrupted until loop yields. Upstream _thread.interrupt_main routes through main SIGINT handler and parks signals during Windows protocol writes. First stable upstream v0.10.8 (821925f705ce9f20ac8a9d5a0ff1ec834d89d01c); keep separate from earlier milestone tasks. Follow docs/product-contract.md; preserve public extensions, Python-first execution, existing settings/credentials/sessions and integrations. Intake only; no reproduction or test execution in this audit.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- prime-agent-runtime/src/rlm/repl.py:410-455 _request_interrupt fallback comment explicitly admits sync limitation
- prime-agent-runtime/src/rlm/repl.py _send protocol writer

Deduplication / scope boundary:
- PAPI-129 .6 invented bash args/SIGINT masks is earlier scope, not Windows .8 delivery
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Without pthread_kill, an event-gated synchronous loop and finishing repr both interrupt as KeyboardInterrupt and a following cell succeeds.
- [ ] #2 Without pthread_sigmask, interrupts during large display/tagged-stdout writes leave complete protocol frames before interrupt delivery.
- [ ] #3 Unknown/stale targets do nothing; snapshot/restore interrupt parking and Unix behavior remain correct; document supported Windows validation limits.
<!-- AC:END -->
