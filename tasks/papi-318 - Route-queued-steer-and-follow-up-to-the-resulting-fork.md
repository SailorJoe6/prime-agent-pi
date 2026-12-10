---
id: PAPI-318
title: Route queued steer and follow-up to the resulting fork
status: In Design
assignee: []
created_date: '2026-12-10T04:22:00Z'
labels: []
milestone: m-2
dependencies: []
references:
  - >-
    .backlog/tasks/papi-178 -
    Verify-compaction-row-identity-and-queued-branch-routing.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/7e3117ba85718ff618d104dd828f92cfa6d20640
  - >-
    PAPI-178 fork-before-hook/evidence.json SHA-256
    b22dc74d00026e647ff9fe77f34e88b937b87a6067cfdf589f1e8fab1f23d4fe
documentation:
  - docs/product-contract.md
type: bug
ordinal: 318000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
PAPI-178 showed direct runtime fork writing steer and follow-up to the source during the deferred before-fork hook. After hook release, requests used source-only context before replacement bound; the selected fork never received the prompts. Hold arrivals across the actual fork boundary and route them according to the resulting session. The tested boundary is direct runtime; existing daemon and extension callers delegate in source, not proven by a transport test. Navigation behavior is not repair scope.

Preserve existing session state, public Pi extension APIs, Python callers, and selected provider/account and authentication. No automatic fallback, compatibility break, or new state framework. Validate offline with synthetic sessions and faux provider responses.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 For steer and follow-up admitted during a deferred fork, neither prompt is dispatched nor appended to the source while the fork is unresolved. After successful replacement, each reaches the selected destination once, with the intended ancestry and no source-only context or source append. Cover the before-fork hook and relevant replacement handoff.
- [ ] #2 If fork is cancelled or fails, accepted work stays with the still-valid session or existing recovery path, without silent loss, double delivery or writes to an unbound destination. Preserve normal caller binding and existing cancellation/error reporting.
<!-- AC:END -->
