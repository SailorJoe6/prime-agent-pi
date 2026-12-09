---
id: PAPI-268
title: Filter unsupported mapped none effort for Codex Astra and Sol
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/d839db4384a056779034a7d827a7d09c6d2dd9f5
documentation:
  - doc-5
  - docs/product-contract.md
type: bug
ordinal: 268000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream v0.10.8. The actual patch adds the none-effort guard only; despite its broad commit title it does not newly add temperature or flex filtering. Match the real ChatGPT backend host/path rather than blocking caller gateways. Follow docs/product-contract.md; preserve public v0.9.8 extensibility, Python-first behavior, settings, credentials, sessions, Orca and Prime Claw. Intake only; no Pi defect reproduction or implementation is claimed.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/ai/src/providers/openai-codex-responses.ts:319-328 emits any non-null mapped effort
- packages/ai/src/providers/openai-codex-responses.ts:307-312 temperature/serviceTier are separate existing behavior
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Captured requests omit literal mapped reasoning.effort none for Astra/Sol on default and explicit ChatGPT backend hosts, preserving non-none levels.
- [ ] #2 Non-Astra/Sol and non-ChatGPT gateways, lookalike hosts and other paths keep caller none; public options are not removed.
<!-- AC:END -->
