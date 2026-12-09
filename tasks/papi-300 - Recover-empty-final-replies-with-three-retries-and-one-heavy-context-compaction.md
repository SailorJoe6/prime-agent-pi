---
id: PAPI-300
title: >-
  Recover empty final replies with three retries and one heavy-context
  compaction
status: In Design
assignee: []
created_date: '2026-12-09T17:14:00Z'
labels: []
milestone: m-9
dependencies:
  - PAPI-193
  - PAPI-274
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.8
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/821925f705ce9f20ac8a9d5a0ff1ec834d89d01c/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/e3df0f23fa22c13fcf5028a5258b9ddb8871a06d
documentation:
  - doc-5
  - docs/product-contract.md
type: bug
ordinal: 300000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Pi _processAgentEvent currently guards a single incomplete-answer retry using a boolean. Upstream .8 allows three retries for incomplete final replies and at most one forced compaction before reissue when context >= half window or >=200000 tokens, respecting compaction enablement/pending request. Keep older PAPI-193 Done intact; this is its .8 successor, not a retroactive .3 requirement.

First stable v0.10.8. Follow docs/product-contract.md; preserve all public v0.9.8 extension/TUI APIs, Python callers, existing settings/credentials/sessions, Orca and Prime Claw. This is backlog intake only, not implementation or publication authority. Validate later with offline deterministic fixtures and explicit RED/GREEN evidence; no tests ran in this audit. This later retry ladder applies to empty normal-stop replies; explicit length stops follow separate v0.10.8 PAPI-274 and must not be retried by this ladder.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/coding-agent/src/core/agent-session.ts:4936-4951 one-retry branch; _checkCompaction
- packages/coding-agent/src/core/compaction

Deduplication / scope boundary:
- PAPI-193 Done (.3 once-retry baseline)
- PAPI-124 (.6 compaction cancellation foundation)
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 An answer-owing empty stop reply can recover on the third retry; four consecutive invalid replies fail visibly without a fourth retry; sanctioned silent notices do not enter this ladder.
- [ ] #2 A heavy-context invalid reply triggers at most one enabled forced compaction before retry, while lower contexts do not; window unknown uses the 200000-token guard.
- [ ] #3 Post-compaction retry removes the failed reply even behind a kernel-state notice and preserves that notice; skip/failure falls through to bounded retry and user cancellation stops work.
<!-- AC:END -->
