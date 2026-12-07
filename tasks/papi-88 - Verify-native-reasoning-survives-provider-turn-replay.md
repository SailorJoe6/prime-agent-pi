---
id: PAPI-88
title: Verify native reasoning survives provider turn replay
status: In Design
assignee: []
created_date: '2026-12-07T17:10:00Z'
labels: []
milestone: m-3
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.3
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/efb25e2be62507f8a13a157545d031da213abac9/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/c12acadaa34fff38c7d0ac942622fa9359bb715f
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/a4272b48f6216233b16f7bd9ff24119f4922a6dd
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/61e94ce8a9ee7ee7af3f27c4746e94308235ebe2
  - PAPI-47
  - PAPI-55
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 88000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable .3 #3976/#4012/#4013. Existing inventory identifies possible losses of empty signed thinking and multiple signed Bedrock blocks sharing one index. PAPI-47 handles .2 unsigned endpoint policy and PAPI-55 handles Haiku request controls, not these .3 stream/storage/replay outcomes. No replay tests were run in this audit.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Offline stream→stored assistant→next-request fixtures cover Responses encrypted reasoning and signed/redacted/reasoning-only blocks on the analogous supported adapters.
- [ ] #2 Distinct Bedrock signatures under one content index remain separate and replayable in the emitted next-request representation.
- [ ] #3 Record safe or faulty dispositions by concrete fixture; specify only observed independent repairs without a provider rewrite or changing provider selection.
<!-- AC:END -->
