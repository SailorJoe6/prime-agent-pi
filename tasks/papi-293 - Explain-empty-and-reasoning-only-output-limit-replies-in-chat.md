---
id: PAPI-293
title: Explain empty and reasoning-only output-limit replies in chat
status: In Design
assignee: []
created_date: '2026-12-09T17:14:00Z'
labels: []
milestone: m-9
dependencies:
  - PAPI-274
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.8
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/821925f705ce9f20ac8a9d5a0ff1ec834d89d01c/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/66e0b0b828a261b6a21175be7638403a33ca8c4e
documentation:
  - doc-5
  - docs/product-contract.md
type: spike
ordinal: 293000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Upstream renders a persistent, non-abort truncation diagnostic for length replies with no visible text/completed tool calls, including reasoning-only output and token count. Current Pi PAPI-193 behavior converts length to error and retries once; source evidence is not proof of the new TUI diagnostic on live and restored history. Reconcile new .8 display with existing older retry and ACP outcomes, without reopening their tasks or silently changing them.

First stable v0.10.8. Follow docs/product-contract.md; preserve all public v0.9.8 extension/TUI APIs, Python callers, existing settings/credentials/sessions, Orca and Prime Claw. This is backlog intake only, not implementation or publication authority. Validate later with offline deterministic fixtures and explicit RED/GREEN evidence; no tests ran in this audit.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/coding-agent/src/core/agent-session.ts:4719-4738 _settleFinalAnswer
- packages/coding-agent/src/modes/interactive/components/assistant-message.ts
- packages/coding-agent/src/modes/acp/acp-stop-reason.ts

Deduplication / scope boundary:
- PAPI-193 Done (.3 once-retry final-answer contract)
- PAPI-71 In Progress protected (.0 ACP mapping); no widening
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 An offline live and restored empty/reasoning-only length reply produces visible actionable output-limit guidance, not silent idle; token count is included when observed.
- [ ] #2 A visible text reply or completed tool call does not get the empty-reply diagnostic; later retry-row suppression cannot erase a valid truncation explanation.
- [ ] #3 Document interaction with PAPI-193 and ACP max_tokens; preserve existing older guarantees and separately report any actual compatibility conflict.
<!-- AC:END -->
