---
id: PAPI-181
title: Verify stable request affinity through resume and auxiliary calls
status: In Design
assignee: []
created_date: '2026-12-07T17:26:00Z'
labels: []
milestone: m-2
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.2
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/ea9d9602ec0938d9e454e8963107cd85af1565c6/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/e2229869b719ce1698f67d21947eccab26d2ddaa
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/c4c238ca025e382d96fb5f37e6328ca77fb82ef3
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/agent-session.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/ai/src/providers/openai-codex-responses.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/ai/src/providers/openai-completions.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/ai/src/providers/openai-responses.ts
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 181000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable v0.10.2. Outcome: Provider-native session/cache affinity remains stable across saved-session resume and reaches main, side-question, compaction, refinement and branch-summary requests without moving maintenance calls onto a session WebSocket. Pi analogue at e5c4410a5555fec75e1410d86511af48abe0cbdc: packages/coding-agent/src/core/agent-session.ts, packages/ai/src/providers/openai-codex-responses.ts, packages/ai/src/providers/openai-completions.ts, packages/ai/src/providers/openai-responses.ts. Evidence limit: Inventory cites existing OpenCode maintenance coverage but does not settle every provider/native-affinity or stable restart route. PAPI-44 is later universal X-PI-Session-Id, not replacement of native fields. Read-only intake; no reproduction/test execution or confirmed Pi defect is claimed. Preserve documented extensibility, Python callers, state, selected provider/account and existing live task ownership.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Provider-native session/cache affinity remains stable across saved-session resume and reaches main, side-question, compaction, refinement and branch-summary requests without moving maintenance calls onto a session WebSocket.
- [ ] #2 Offline request captures distinguish two sessions, a restart/resume and sessionless calls; preserve OpenCode/Codex/native affinity and explicitly check custom header precedence without live account use.
- [ ] #3 Record exact source/fixture evidence and classify already safe, architecture-specific N/A, or demonstrated defect with finite separately reviewable repair scope; do not implement based on source resemblance alone.
<!-- AC:END -->
