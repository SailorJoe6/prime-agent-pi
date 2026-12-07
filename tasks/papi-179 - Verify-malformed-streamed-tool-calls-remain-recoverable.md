---
id: PAPI-179
title: Verify malformed streamed tool calls remain recoverable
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/5e9505f1ced2355a80b4eb9c6a35268fc52f5a79
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/ai/src/providers/openai-completions.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/ai/src/providers/mistral.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/agent/src/agent-loop.ts
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 179000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable v0.10.2. Outcome: A nameless streamed call does not silently terminate or poison future requests; mixed named/nameless calls retain valid work and recorded legacy nameless calls can be replayed safely. Pi analogue at e5c4410a5555fec75e1410d86511af48abe0cbdc: packages/ai/src/providers/openai-completions.ts, packages/ai/src/providers/mistral.ts, packages/agent/src/agent-loop.ts. Evidence limit: No stream→tool dispatch→next-request replay fixture inspected this symptom at the current pin. Read-only intake; no reproduction/test execution or confirmed Pi defect is claimed. Preserve documented extensibility, Python callers, state, selected provider/account and existing live task ownership.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A nameless streamed call does not silently terminate or poison future requests; mixed named/nameless calls retain valid work and recorded legacy nameless calls can be replayed safely.
- [ ] #2 Capture missing-name-only, mixed-call and old-saved-call scenarios at offline provider/session boundaries; error or omission must let valid model work proceed without inventing a valid function name.
- [ ] #3 Record exact source/fixture evidence and classify already safe, architecture-specific N/A, or demonstrated defect with finite separately reviewable repair scope; do not implement based on source resemblance alone.
<!-- AC:END -->
