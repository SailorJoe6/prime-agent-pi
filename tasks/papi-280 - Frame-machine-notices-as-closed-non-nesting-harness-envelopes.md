---
id: PAPI-280
title: Frame machine notices as closed non-nesting harness envelopes
status: In Design
assignee: []
created_date: '2026-12-09T17:13:00Z'
labels: []
milestone: m-9
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.8
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/821925f705ce9f20ac8a9d5a0ff1ec834d89d01c/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/683254fae550f30751d78c43223cb75d44839747
documentation:
  - doc-5
  - docs/product-contract.md
type: feature
ordinal: 280000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream v0.10.8. Replace bare bracket pseudo-role notice headers with closed harness_notice envelopes across inbox/bash/cell notices and prompt/compaction guidance. Escape embedded opening/closing envelope tags from untrusted command/output bodies without damaging ordinary markup. Follow docs/product-contract.md; preserve public v0.9.8 extensibility, Python-first behavior, settings, credentials, sessions, Orca and Prime Claw. Intake only; no Pi defect reproduction or implementation is claimed.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- prime-agent-runtime/src/rlm/bash.py:728-757 completion route
- packages/coding-agent/src/core/prompts/rlm.ts current bracket-header completion guidance
- packages/coding-agent/src/core/agent-session.ts custom completion creation

Deduplication / scope boundary:
- PAPI-110/111 In Design older inbox baseline must not gain .8 format implicitly
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Model-facing bash/cell/inbox/reminder fixture notices have one balanced harness_notice envelope; hostile mixed-case closing/nested tags cannot escape or nest it; embedded inbox items remain distinct and readable.
- [ ] #2 Prompts and compaction recovery instructions agree with new notice form; no command output is duplicated or lost and consumed notices still retract; public Python result shapes remain unchanged.
<!-- AC:END -->
