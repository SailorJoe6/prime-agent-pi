---
id: PAPI-275
title: Keep thinking and output budgets inside remaining context room
status: In Design
assignee: []
created_date: '2026-12-09T17:13:00Z'
updated_date: '2026-12-09T17:20:00Z'
labels: []
milestone: m-9
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.8
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/821925f705ce9f20ac8a9d5a0ff1ec834d89d01c/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/e9daf7b1b0d17c26e3fcc9626038de9c9c4c9b94
documentation:
  - doc-5
  - docs/product-contract.md
type: spike
ordinal: 275000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream v0.10.8. Assess Anthropic/Bedrock budget-folding room after estimated or anchored input. Folded max_tokens must respect remaining context without producing locally invalid too-small thinking requests or disabling overflow recovery. Follow docs/product-contract.md; preserve public v0.9.8 extensibility, Python-first behavior, settings, credentials, sessions, Orca and Prime Claw. Intake only; no Pi defect reproduction or implementation is claimed.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/ai/src/providers/simple-options.ts:25-52 folds against model max only
- packages/ai/src/providers/anthropic.ts
- packages/ai/src/providers/amazon-bedrock.ts

Deduplication / scope boundary:
- PAPI-182 In Design Bedrock transport parity is older and not this .8 room clamp
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Captured budget-based Anthropic and Bedrock requests with constrained room fit combined thinking/output into remaining window and keep valid minimum thinking/output.
- [ ] #2 Adaptive/non-Claude controls remain unchanged; unknown ceiling or room below minimum reaches normal provider overflow recovery rather than new local invalid-budget failure.
- [ ] #3 For actual anthropic-messages and bedrock-converse-stream API identifiers, compaction/output headroom uses the effective folded request budget seen on the wire, with adaptive/non-Claude controls; record equivalent Pi evidence or the finite defect before repair.
<!-- AC:END -->
