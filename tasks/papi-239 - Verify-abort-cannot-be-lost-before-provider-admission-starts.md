---
id: PAPI-239
title: Verify abort cannot be lost before provider admission starts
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/a9392f42cc8a2a1ff16e426e24140453a451e89b
documentation:
  - doc-5
  - docs/product-contract.md
type: spike
ordinal: 239000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Upstream arms cancellation across pickup-to-AgentStart and silent provider holds. Pi constructs a controller in Agent._createRun, but daemon queue/admission handoff and abort timing need boundary proof. Upstream Herdr/A2A/test-isolation portions introduce no separate user feature. First stable upstream v0.10.8 (821925f705ce9f20ac8a9d5a0ff1ec834d89d01c); keep separate from earlier milestone tasks. Follow docs/product-contract.md; preserve public extensions, Python-first execution, existing settings/credentials/sessions and integrations. Intake only; no reproduction or test execution in this audit.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/agent/src/agent.ts:518 creates AbortController in run admission
- packages/coding-agent/src/core/agent-session.ts session input pump/admission
- packages/coding-agent/src/modes/daemon/daemon-mode.ts worker prompt/abort dispatch

Deduplication / scope boundary:
- PAPI-222 .4 whole-run busy/cancel boundary differs
- PAPI-196 Done pre-send Codex transport reuse differs
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Abort after queue pickup but before AgentStart prevents provider work and settles one cancelled run.
- [ ] #2 Abort during a silent provider hold promptly cancels without waiting for provider data, and next prompt remains runnable.
- [ ] #3 No unbalanced start/end events, stale assistant rows or rewrite of an already committed terminal outcome.
<!-- AC:END -->
