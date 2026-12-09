---
id: PAPI-193
title: Verify empty or truncated final answers cannot silently succeed
status: In Progress
assignee: []
created_date: '2026-12-07T17:27:00Z'
updated_date: '2026-12-09T12:50:00Z'
labels: []
milestone: m-3
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.3
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/efb25e2be62507f8a13a157545d031da213abac9/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/d919386ab51deaf69097bb2b9ebc716349c4abc7
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/agent-session.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/agent/src/agent-loop.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/modes/acp/acp-mode.ts
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 193000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable v0.10.3. Outcome: An ordinary turn with no visible final answer or output-limit truncation retries once and then fails visibly, while sanctioned notice/message acknowledgements may remain silent. Pi analogue at e5c4410a5555fec75e1410d86511af48abe0cbdc: packages/coding-agent/src/core/agent-session.ts, packages/agent/src/agent-loop.ts, packages/coding-agent/src/modes/acp/acp-mode.ts. Evidence limit: PAPI-75 covers incomplete thinking streams and PAPI-71 max_tokens; neither AC proves this distinct ordinary-final-answer retry contract. Read-only intake; no reproduction/test execution or confirmed Pi defect is claimed. Preserve documented extensibility, Python callers, state, selected provider/account and existing live task ownership.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 An ordinary turn with no visible final answer or output-limit truncation retries once and then fails visibly, while sanctioned notice/message acknowledgements may remain silent.
- [ ] #2 Faux final-answer fixtures cover empty, truncated, second failure, successful recovery and silent sanctioned acknowledgement; ACP reports failure rather than end_turn after exhausted invalid final answers.
- [ ] #3 Record exact source/fixture evidence and classify already safe, architecture-specific N/A, or demonstrated defect with finite separately reviewable repair scope; do not implement based on source resemblance alone.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Compare released v0.10.3 (#3968, d919386ab51deaf69097bb2b9ebc716349c4abc7) with the current Pi final-response path. Trace ordinary prompt completion through agent-loop and AgentSession to ACP, and trace the actual notice/message acknowledgement entry points. Distinguish the existing ACP `length` → `max_tokens` mapping from a verified retry and terminal outcome. Keep incomplete stream replay (PAPI-75), provider-limit handling (PAPI-71), tool continuation, and explicit Python end-turn separate.
2. In the existing faux-backed session and ACP suites, pin and run the unchanged Pi baseline offline. Cover empty/whitespace/thinking-only ordinary final responses, output-limit stops with and without partial text, one retry followed by a visible valid answer, and two invalid replies followed by a visible failure with no third attempt. Check actual ACP completion (no `end_turn` on exhaustion), plus a real sanctioned notice/message path that can stop silently without retry. Use ordinary visible success and applicable tool/end-turn paths as controls; observe attempts and outcomes, not private helper calls.
3. Classify each case as already safe, architecture-specific N/A with evidence, or a demonstrated defect. Fix only the proven supported-path gaps at the narrowest shared boundary; preserve selected route/account, cancellation, streaming and existing public/Python behavior. Do not add provider fallback, redesign retries or streams, or generate live provider traffic. Re-run each changed suite directly with faux inputs and run `npm run check`; add a changelog fragment only for a user-visible repair. Record exact baseline/candidate revisions, fixture results and any unverified surface, then publish the feature candidate for independent review before integration.
<!-- SECTION:PLAN:END -->
