---
id: PAPI-240
title: Exclude claude-fable models from implicit fallback selection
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/0eedd75c74598a02d85b325e4be13c5013f6418e
documentation:
  - doc-5
  - docs/product-contract.md
type: bug
ordinal: 240000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Pi model-resolver.ts has first-entry fallbacks without the released Fable exclusion. Apply exclusion only to implicit default/fallback, not an explicit user selection or valid saved default. First stable upstream v0.10.8 (821925f705ce9f20ac8a9d5a0ff1ec834d89d01c); keep separate from earlier milestone tasks. Follow docs/product-contract.md; preserve public extensions, Python-first execution, existing settings/credentials/sessions and integrations. Intake only; no reproduction or test execution in this audit.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/coding-agent/src/core/model-resolver.ts:190-191 providerModels[0] template fallback
- packages/coding-agent/src/core/model-resolver.ts:376,383,654,679 first-entry/default resolution; no fable exclusion

Deduplication / scope boundary:
- PAPI-95 .7 live default selection, not this .8 exclusion/canonical-default preference
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A roster with claude-fable first never picks it implicitly across interactive/headless/startup and unavailable-default substitution.
- [ ] #2 When served, provider canonical default wins before first fallback-eligible served model, preserving configured twin metadata.
- [ ] #3 Explicit CLI/model/saved Fable selections continue to work; provider scopes and auth eligibility remain authoritative.
<!-- AC:END -->
