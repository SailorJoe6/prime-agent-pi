---
id: PAPI-242
title: Verify authentication guidance paths exist in Pi installed payloads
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/7f9e4c304f5d62268bc03a53233d7bf10440e522
documentation:
  - doc-5
  - docs/product-contract.md
type: spike
ordinal: 242000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Upstream removes references to deleted providers/models docs and uses shipped README. Pi still ships these docs through its packaging path, so no automatic README rewrite is warranted; verify actual resolved paths in both source and native install. First stable upstream v0.10.8 (821925f705ce9f20ac8a9d5a0ff1ec834d89d01c); keep separate from earlier milestone tasks. Follow docs/product-contract.md; preserve public extensions, Python-first execution, existing settings/credentials/sessions and integrations. Intake only; no reproduction or test execution in this audit.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/coding-agent/src/core/auth-guidance.ts:1-12 uses getDocsPath providers.md/models.md
- packages/coding-agent/docs/providers.md and models.md exist
- scripts/pack-prime-agent-release.mjs:222 copies docs and README

Deduplication / scope boundary:
- PAPI-121 MCP connection guidance differs
- PAPI-61 Done packaging is not reopened
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 No-model and missing-key messages name readable documentation inside source and packaged fixtures.
- [ ] #2 If existing Pi docs remain shipped and resolve correctly, record already-safe evidence; otherwise fix only broken guidance path with a shipped fallback.
- [ ] #3 Explicit package-root overrides and source checkout fallbacks do not point into absent upstream Rust docs.
<!-- AC:END -->
