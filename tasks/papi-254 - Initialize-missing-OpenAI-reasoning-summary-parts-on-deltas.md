---
id: PAPI-254
title: Initialize missing OpenAI reasoning summary parts on deltas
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/4b610481b7dc96e25022df82a9dde0217ce81e52
documentation:
  - doc-5
  - docs/product-contract.md
type: bug
ordinal: 254000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Pi only appends response.reasoning_summary_text.delta when last summary part exists, and lastPart.text += delta assumes text. Upstream lazily creates/replaces missing summary/part/text then always emits the thinking delta. First stable upstream v0.10.8 (821925f705ce9f20ac8a9d5a0ff1ec834d89d01c); keep separate from earlier milestone tasks. Follow docs/product-contract.md; preserve public extensions, Python-first execution, existing settings/credentials/sessions and integrations. Intake only; no reproduction or test execution in this audit.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/ai/src/providers/openai-responses-shared.ts:336-350 lastPart guard and text append

Deduplication / scope boundary:
- PAPI-88 protected reasoning replay is different .3 outcome
- PAPI-106 .6 completions reasoning identity differs
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Reasoning deltas with missing/empty/malformed summary or missing text survive streamed assembly and emitted thinking_delta.
- [ ] #2 Normal part-added flow is unchanged and repeated fragments appear exactly once in settled content and replay.
- [ ] #3 Cover both OpenAI Responses and Codex shared processor without modifying protected PAPI-88 work.
<!-- AC:END -->
