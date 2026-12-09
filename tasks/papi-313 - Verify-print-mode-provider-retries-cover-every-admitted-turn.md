---
id: PAPI-313
title: Verify print-mode provider retries cover every admitted turn
status: In Design
assignee: []
created_date: '2026-12-09T17:15:00Z'
labels: []
milestone: m-9
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.8
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/821925f705ce9f20ac8a9d5a0ff1ec834d89d01c/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/cd14a928e4aef0702055b40f555c27aa6fd7a10d
documentation:
  - doc-5
  - docs/product-contract.md
type: spike
ordinal: 313000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Upstream Rust print previously bypassed shared auto-retry. Pi print calls the same AgentSession connection used by normal execution, which already has provider retry processing; absence of Rust wrapper is not a gap. Prove the full .8 observable contract before any repair, including continuations and image routing.

First stable v0.10.8. Follow docs/product-contract.md; preserve all public v0.9.8 extension/TUI APIs, Python callers, existing settings/credentials/sessions, Orca and Prime Claw. This is backlog intake only, not implementation or publication authority. Validate later with offline deterministic fixtures and explicit RED/GREEN evidence; no tests ran in this audit.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/coding-agent/src/modes/print-mode.ts:114-121 promptAndWait/headless completion
- packages/coding-agent/src/core/agent-session.ts:_createRetryPromiseForAgentEnd, _handleRetryableError
- packages/coding-agent/src/core/provider-retry.ts:providerRetryDelay

Deduplication / scope boundary:
- PAPI-193 Done incomplete-answer retries, distinct from transient HTTP print wiring
- PAPI-149 .6 daemon print lease, not retry
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Offline print text/JSON retries 429 (respect Retry-After) and 503 with bounded shared backoff and exits 0 on recovery; disabled retry is one-shot and exhausted retry exits 1 with provider error.
- [ ] #2 Each retry episode emits paired JSON auto_retry_start/end and exactly one durable provider_retry_outcome; CLI prompts plus goal/autonomous continuation turns use the same policy.
- [ ] #3 Ctrl-C ends backoff without admitting later prompts/continuations; image-routed retry retains selected serving route/model, cancellation and existing extension hooks. Record equivalent paths and repair only proven remainder.
<!-- AC:END -->
