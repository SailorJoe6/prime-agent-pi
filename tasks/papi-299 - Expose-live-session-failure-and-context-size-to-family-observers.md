---
id: PAPI-299
title: Expose live session failure and context size to family observers
status: In Design
assignee: []
created_date: '2026-12-09T17:14:00Z'
labels: []
milestone: m-9
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.8
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/821925f705ce9f20ac8a9d5a0ff1ec834d89d01c/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/e3df0f23fa22c13fcf5028a5258b9ddb8871a06d
documentation:
  - doc-5
  - docs/product-contract.md
type: feature
ordinal: 299000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Add lastError/lastErrorAt and contextTokens/contextWindow on live session summaries, roster and agent_observe. Current Pi source search has no lastErrorAt session projection; existing goal/job lastError is unrelated.

First stable v0.10.8. Follow docs/product-contract.md; preserve all public v0.9.8 extension/TUI APIs, Python callers, existing settings/credentials/sessions, Orca and Prime Claw. This is backlog intake only, not implementation or publication authority. Validate later with offline deterministic fixtures and explicit RED/GREEN evidence; no tests ran in this audit.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/coding-agent/src/modes/daemon/daemon-protocol.ts:session summary types
- packages/coding-agent/src/core/agent-session.ts:turn settlement
- packages/coding-agent/skills/agent-observe
- packages/coding-agent/src/modes/daemon/daemon-mode.ts:roster projection
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A failed turn that becomes idle exposes a bounded error and timestamp consistently on state/roster/agent_observe.
- [ ] #2 A later clean reply clears the error; session replacement cannot inherit the retired identity’s error; current context count/window follows the active model.
- [ ] #3 Optional metadata remains locally degradable for older daemon peers, does not widen family access, and does not introduce a startup dependency.
<!-- AC:END -->
