---
id: PAPI-294
title: Prove Bedrock rejects corrupt event-stream checksums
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/a1a62f485030805a54baa3b9680e76e22ec5a400
documentation:
  - doc-5
  - docs/product-contract.md
type: spike
ordinal: 294000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Upstream previously dropped CRC-corrupt frames and could finish cleanly with missing usage. Pi uses the AWS SDK iterator, not the Rust decoder, and catches thrown errors. Installed @smithy/eventstream-codec source was not available at the direct expected node_modules path, so do not claim SDK delegation establishes parity. Verify the actual locked SDK boundary separately from profile handling.

First stable v0.10.8. Follow docs/product-contract.md; preserve all public v0.9.8 extension/TUI APIs, Python callers, existing settings/credentials/sessions, Orca and Prime Claw. This is backlog intake only, not implementation or publication authority. Validate later with offline deterministic fixtures and explicit RED/GREEN evidence; no tests ran in this audit.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/ai/src/providers/amazon-bedrock.ts:212-275 ConverseStreamCommand, iterator and error settlement
- packages/ai/package.json
- package-lock.json

Deduplication / scope boundary:
- PAPI-182 (.2 profile/streamed reply verification, not CRC integrity)
- PAPI-58 Done cache eligibility only
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A local Bedrock response with corrupt prelude CRC or corrupt final metadata CRC followed by clean EOF settles as stream error, never clean done/zero usage.
- [ ] #2 Valid frames before corruption remain in the partial reply and a valid-stream control records usage normally, including chunk-split corruption.
- [ ] #3 Record locked SDK decoder and provider error-propagation evidence; classify already safe or propose the finite demonstrated fix without requiring Rust decoder internals.
<!-- AC:END -->
