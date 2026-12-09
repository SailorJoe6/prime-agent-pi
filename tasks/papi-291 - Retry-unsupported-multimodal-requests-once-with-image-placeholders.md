---
id: PAPI-291
title: Retry unsupported multimodal requests once with image placeholders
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/43091d34dc4ec42b379030c32ecd660eb7b5cbfe
documentation:
  - doc-5
  - docs/product-contract.md
type: bug
ordinal: 291000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Pi already replaces images for models known text-only, but lacks upstream reactive recovery when catalog metadata claims vision and the backend rejects it. Add a same-route bounded fallback for explicit unsupported-image 400/422 errors before streamed content; preserve the selected model/account and stored original images.

First stable v0.10.8. Follow docs/product-contract.md; preserve all public v0.9.8 extension/TUI APIs, Python callers, existing settings/credentials/sessions, Orca and Prime Claw. This is backlog intake only, not implementation or publication authority. Validate later with offline deterministic fixtures and explicit RED/GREEN evidence; no tests ran in this audit.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/ai/src/providers/transform-messages.ts:35 downgradeUnsupportedImages
- packages/ai/src/stream.ts
- packages/coding-agent/src/core/agent-session.ts:provider request/model routing

Deduplication / scope boundary:
- PAPI-162 (.6 explicit image block, not backend rejection fallback)
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A user-image or tool-result-image request rejected as unsupported multimodal retries exactly once on the same route with text placeholders and no image bytes.
- [ ] #2 Later calls to that live target retain the discovered text-only capability, including auth request-model overrides, without downgrading another model selected mid-turn.
- [ ] #3 Unrelated format/size/schema errors, 429/5xx, cancellation and already-started visible streams do not trigger downgrade; recompute output budget on stripped context and propagate second failure.
<!-- AC:END -->
