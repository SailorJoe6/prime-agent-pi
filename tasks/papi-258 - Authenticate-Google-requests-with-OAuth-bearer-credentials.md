---
id: PAPI-258
title: Authenticate Google requests with OAuth bearer credentials
status: In Design
assignee: []
created_date: '2026-12-09T17:12:00Z'
labels: []
milestone: m-9
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.8
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/821925f705ce9f20ac8a9d5a0ff1ec834d89d01c/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/bb1866db093c9156b264d334fc2b678585fc0144
documentation:
  - doc-5
  - docs/product-contract.md
type: feature
ordinal: 258000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream v0.10.8. Recognize GEMINI_ACCESS_TOKEN after GEMINI_API_KEY, ya29. and explicit Bearer forms, with optional quota project; preserve explicit caller authentication headers. Follow docs/product-contract.md; preserve public v0.9.8 extensibility, Python-first behavior, settings, credentials, sessions, Orca and Prime Claw. Intake only; no Pi defect reproduction or implementation is claimed.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/ai/src/providers/google.ts:328-347 passes apiKey into GoogleGenAI
- packages/ai/src/env-api-keys.ts Google environment resolution

Deduplication / scope boundary:
- PAPI-87 In Design is older system-instruction SDK shape, not OAuth credential routing
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Offline SDK-wire captures use x-goog-api-key for normal keys and exactly one Authorization Bearer for access tokens; API key env precedence is retained.
- [ ] #2 GEMINI_USER_PROJECT then GOOGLE_CLOUD_QUOTA_PROJECT supplies x-goog-user-project only on bearer requests unless caller already supplied it; no secret is logged.
<!-- AC:END -->
