---
id: PAPI-234
title: Send GPT-6.2 Codex guidance as a cacheable developer prefix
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/f55d6fe9a5d67d2999ca7ee53c28cffa4cdaa320
documentation:
  - doc-5
  - docs/product-contract.md
type: bug
ordinal: 234000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Current Codex request builder always places reusable guidance in top-level instructions. Upstream GPT-6.2 family instead prepends a developer/input_text item and omits instructions to preserve prefix cache eligibility. First stable upstream v0.10.8 (821925f705ce9f20ac8a9d5a0ff1ec834d89d01c); keep separate from earlier milestone tasks. Follow docs/product-contract.md; preserve public extensions, Python-first execution, existing settings/credentials/sessions and integrations. Intake only; no reproduction or test execution in this audit.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/ai/src/providers/openai-codex-responses.ts:285-301 buildRequestBody
- packages/ai/src/providers/openai-codex-responses.ts:1167 continuation message conversion

Deduplication / scope boundary:
- PAPI-88 In Progress protected: reasoning replay, not this caching request shape
- PAPI-181 affinity is separate
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 GPT-6.2-family wire captures contain sanitized guidance once as input[0] developer/input_text; absent guidance retains default guidance.
- [ ] #2 Older Codex models preserve existing instructions behavior.
- [ ] #3 Unchanged prefix uses websocket continuation delta without duplicate developer items; changed guidance invalidates continuation and full-input fallback remains correct.
<!-- AC:END -->
