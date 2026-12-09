---
id: PAPI-264
title: Report ACP live context usage and per-prompt token totals
status: In Design
assignee: []
created_date: '2026-12-09T17:12:00Z'
labels: []
milestone: m-9
dependencies:
  - PAPI-84
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.8
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/821925f705ce9f20ac8a9d5a0ff1ec834d89d01c/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/2705daabda058ab90108cc3e10a54dfad3c1111c
documentation:
  - doc-5
  - docs/product-contract.md
type: feature
ordinal: 264000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream v0.10.8. Emit usage_update context tokens/window and cumulative USD session cost; aggregate successful assistant usage on each session/prompt response and reset at prompt admission. Follow docs/product-contract.md; preserve public v0.9.8 extensibility, Python-first behavior, settings, credentials, sessions, Orca and Prime Claw. Intake only; no Pi defect reproduction or implementation is claimed.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/coding-agent/src/modes/acp/acp-events.ts:136-323 event switch has no usage_update
- packages/coding-agent/src/modes/acp/acp-mode.ts:1004-1154 prompt response lifecycle

Deduplication / scope boundary:
- PAPI-84 Done auxiliary spend is not ACP usage export
- PAPI-71 In Progress is protected token-stop repair, not usage
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Credential-free ACP fixtures expose usage_update used/size/cost across model calls and model switches; cumulative session cost and prompt totals are not confused.
- [ ] #2 Prompt usage includes input/output/cache-read/cache-write/total; aborted/error calls are excluded; model-less commands and cancelled prompts do not inherit stale usage.
<!-- AC:END -->
