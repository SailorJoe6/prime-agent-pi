---
id: PAPI-306
title: Let background completion wakes wait for the current ACP answer
status: In Design
assignee: []
created_date: '2026-12-09T17:14:00Z'
labels: []
milestone: m-9
dependencies:
  - PAPI-110
  - PAPI-111
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.8
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/821925f705ce9f20ac8a9d5a0ff1ec834d89d01c/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/f72d8f123675e6e49dce786754a87b36a7601b7b
documentation:
  - doc-5
  - docs/product-contract.md
type: bug
ordinal: 306000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Pi steering-stop predicate checks any queued next_turn_boundary action; upstream .8 exempts internal bash/cell-only wake rows so an ACP prompt awaiting a handle across cells can reach its visible answer. Genuine user steering/agent messages still cut. Earlier inbox foundation is not this .8 ordering fix.

First stable v0.10.8. Follow docs/product-contract.md; preserve all public v0.9.8 extension/TUI APIs, Python callers, existing settings/credentials/sessions, Orca and Prime Claw. This is backlog intake only, not implementation or publication authority. Validate later with offline deterministic fixtures and explicit RED/GREEN evidence; no tests ran in this audit.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/coding-agent/src/core/agent-session.ts:3376-3387 _steeringStopPending and _admitKernelNotice
- packages/coding-agent/src/modes/acp/acp-mode.ts:prompt completion

Deduplication / scope boundary:
- PAPI-110/PAPI-111 .6 inbox prerequisites, not this .8 boundary rule
- PAPI-118 .6 in-turn ACP steering
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 An ACP prompt that awaits a bash handle across tool cells reaches its final answer even if a detached bash/cell completion is queued at the post-tool boundary.
- [ ] #2 Background-only direct and inbox wake batches deliver at natural end without losing their completion; real user steering and batches carrying unseen agent mail retain priority/cut behavior.
- [ ] #3 Persisted/recovered coalesced rows preserve their delivery classification; an already-shown unread message cannot justify repeated cuts, and an unaccepted shown message is not lost.
<!-- AC:END -->
