---
id: PAPI-88
title: Verify native reasoning survives provider turn replay
status: Done
assignee: []
created_date: '2026-12-07T17:10:00Z'
updated_date: '2026-12-09T17:38:00Z'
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
- [x] #1 Offline stream→stored assistant→next-request fixtures cover Responses encrypted reasoning and signed/redacted/reasoning-only blocks on the analogous supported adapters.
- [x] #2 Distinct Bedrock signatures under one content index remain separate and replayable in the emitted next-request representation.
- [x] #3 Record safe or faulty dispositions by concrete fixture; specify only observed independent repairs without a provider rewrite or changing provider selection.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Baseline the exact Pi source against released upstream v0.10.3 (#3976/#4012/#4013). Treat ordinary encrypted Responses replay as a source-level match only; empty signed blocks and same-index Bedrock blocks are hypotheses, not established defects. Keep PAPI-47 unsigned-endpoint policy and PAPI-55 Haiku request controls unchanged.

2. Use existing adapter suites and disposable offline fixtures. Feed synthetic provider events into the real stream adapter, persist and reload the resulting assistant message through the existing session JSON path, then capture the next request built for the same supported provider/model route. Assert ordered block identity and exact opaque values at storage and at the emitted payload, not just displayed reasoning or a serializer called with a fabricated assistant object. Cover:
   - Responses: encrypted reasoning survives completion (including opaque content supplied in the completed item) and reappears as a native reasoning item, not assistant text.
   - Anthropic and Bedrock: nonempty signed thinking, empty signed thinking, and opaque redacted reasoning in each native format with existing reasoning options. For Bedrock, include two distinct signed blocks reusing one content index; assert both survive separately in order with their own unmodified signatures and are emitted as separate ordered reasoning blocks in the same assistant message. Use split deltas as a control so fragments of one signature are not mistaken for two blocks.
   - Google and Vertex: use native provider identities and reasoning options; cover separately signed native thoughts and visible parts, unsigned continuation, and empty signed text/thought per released #4012. Chat Completions: use the existing Prime Inference DeepSeek-compatible route with a reasoning-only length-limited turn; verify configured reasoning_content wins over an incoming alias without visible text or tool calls. Do not broaden replay to unsupported endpoints.

3. Record the exact source revision, route, expected/observed stored data and wire result, and safe or faulty disposition for each case. Establish baseline results before proposing repairs. Use a targeted break-and-restore control for passing coverage; locate any failure at stream parsing, storage, or payload conversion. Propose only small, independently demonstrated repairs with focused red/green evidence; leave proven paths unchanged. In the later authorized phase, run the touched suites offline from their package roots and the repository checks for any code changes. Record results and remaining gaps in PAPI-88; no live requests, paid tokens, provider/account fallback, compatibility changes, provider rewrite, or package/release qualification.

4. Apply the accepted minimal adapter repairs from the refined offline matrix. Preserve signed-empty replay, opaque Bedrock bytes and block boundaries, Google/Vertex signed parts and unsigned continuations, and nonempty configured Chat reasoning. Do not change Responses behavior. Run the touched and relevant existing offline suites, shuffle ordering cases, verify sensitivity and restoration, and return the exact candidate for review without advancing acceptance criteria.

5. Keep signed Google and Vertex SDK sibling parts separate within one event without splitting genuine cross-event continuations. Cover both adapters via stream, stored assistant JSON, and next request. Keep the DeepSeek fixture on the existing thinking-enabled route and verify the first request; no Chat production change. Review the exact local revision before any integration.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Baseline at a39e91e9449c357695646aae9fc9bd85005cc96d: see /Users/jlanders/.prime/agent/session-artifacts/01a20f77-07d4-756a-a66f-a73feeea8125/papi88-offline-baseline/baseline-review.md and SHA256.json for the immutable initial runs and fixture snapshot. Read-only review accepted the bounded codec findings; see /Users/jlanders/.prime/agent/session-artifacts/01a21997-5572-7559-be8b-c5e6e1059149/papi88-baseline-review-openai-google.md for qualifications. SDK/HTTP capture proves serialized replay behavior, not service acceptance.

Superseding clarification: normal Responses item-done encryption (#3976) replayed correctly. The synthetic regular-GPT terminal-only scenario is unverified as a provider behavior and not a required parity failure; terminal backfill remains xAI-only in Pi and released upstream. No gate expansion. The generic Chat alias failures exercise one omission condition, not three endpoint defects. Refined matrix accepted: 177 passed and 9 failed twice, including seed 4012. See /Users/jlanders/.prime/agent/session-artifacts/01a20f77-07d4-756a-a66f-a73feeea8125/papi88-refined-baseline/refined-baseline-review.md. Supported DeepSeek V4 Flash loses a length-limited reasoning-only turn on replay; the incoming alias survived JSON. Google/Vertex merge signed thoughts and visible parts and omit stored empty signed thought on replay; unsigned continuation passed. Isolated empty signed visible replay was not measured separately. Root authorized the same direct worktree to repair only the measured Anthropic, Bedrock, Google/Vertex and configured Chat omissions. No Responses changes or completion authority.

Root review of 5949f39f0 found no material Anthropic or Bedrock defect. Gemini and Vertex merged a signed empty thought with an unsigned SDK sibling in the same event and transferred the signature to the sibling. Root authorized a bounded revision of the three Google source files and both adapters’ stored-JSON and next-request regressions. The Chat fixture now enables thinking with the existing high reasoning option and asserts that on the first request; no new Chat production defect or change. Provisional local candidate b6f1922cfd7232f8a2202e767d9eba684f0c4115: both Google regressions failed before the revision; 284 offline tests passed on each of seeds 88 and 4012 after it, and full checks passed. Candidate awaits Root review; no integration or completion authorized.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Merged reviewed source b6f1922cfd7232f8a2202e767d9eba684f0c4115 (tree 1a2d7089f70b5bfb877f30624fc7fb440519bd75). Offline fixtures exercised real adapter stream → persisted and reopened assistant JSONL → same-route next request at the SDK or serialized HTTP boundary. Covered signed-empty Anthropic/Bedrock, same-index ordered Bedrock blocks and opaque redacted bytes, Google/Vertex signed parts and unsigned continuations, configured DeepSeek reasoning-only replay, and the unchanged Responses item-done encryption control. 284 tests passed on each of shuffle seeds 88 and 4012; full check and test policy passed; preserved red controls and independent reviews. This proves offline adapter behavior, not live service acceptance or release parity. No release or activation. Owned direct-worktree cleanup follows verified task publication.
<!-- SECTION:FINAL_SUMMARY:END -->
