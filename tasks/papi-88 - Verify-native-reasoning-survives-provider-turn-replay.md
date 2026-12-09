---
id: PAPI-88
title: Verify native reasoning survives provider turn replay
status: In Planning
assignee: []
created_date: '2026-12-07T17:10:00Z'
updated_date: '2026-12-09T16:14:00Z'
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

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Baseline the exact Pi source against released upstream v0.10.3 (#3976/#4012/#4013). Treat ordinary encrypted Responses replay as a source-level match only; empty signed blocks and same-index Bedrock blocks are hypotheses, not established defects. Keep PAPI-47 unsigned-endpoint policy and PAPI-55 Haiku request controls unchanged.

2. Use existing adapter suites and disposable offline fixtures. Feed synthetic provider events into the real stream adapter, persist and reload the resulting assistant message through the existing session JSON path, then capture the next request built for the same supported provider/model route. Assert ordered block identity and exact opaque values at storage and at the emitted payload, not just displayed reasoning or a serializer called with a fabricated assistant object. Cover:
   - Responses: encrypted reasoning survives completion (including encrypted content supplied at completion) and reappears as a native reasoning item, not assistant text.
   - Anthropic and Bedrock: nonempty signed thinking, empty signed thinking, and opaque redacted reasoning in each native format. For Bedrock, include two distinct signed blocks reusing one content index; assert both survive separately in order with their own unmodified signatures and are emitted as separate reasoning blocks. Use split deltas as a control so fragments of one signature are not mistaken for two blocks.
   - Google and Vertex: preserve thought signatures and their association with the corresponding native part on replay. Chat Completions: cover a reasoning-only assistant turn on routes that support reasoning replay; assert the configured native field or details and correct handling of absent visible text. Do not broaden replay to unsupported endpoints.

3. Record the exact source revision, route, expected/observed stored data and wire result, and safe or faulty disposition for each case. Establish baseline results before proposing repairs. Use a targeted break-and-restore control for passing coverage; locate any failure at stream parsing, storage, or payload conversion. Propose only small, independently demonstrated repairs with focused red/green evidence; leave proven paths unchanged. In the later authorized phase, run the touched suites offline from their package roots and the repository checks for any code changes. Record results and remaining gaps in PAPI-88; no live requests, paid tokens, provider/account fallback, compatibility changes, provider rewrite, or package/release qualification.
<!-- SECTION:PLAN:END -->
