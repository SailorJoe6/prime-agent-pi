---
id: PAPI-180
title: Verify compatible requests send one effective Authorization header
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/85755cb8ae111505f8511896ca91a7220f01e8bf
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/ai/src/providers/openai-completions.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/ai/src/providers/openai-responses.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/ai/src/providers/mistral.ts
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 180000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable v0.10.2. Outcome: Explicit model/caller Authorization headers result in one effective case-insensitive authorization field on compatible provider requests. Pi analogue at e5c4410a5555fec75e1410d86511af48abe0cbdc: packages/ai/src/providers/openai-completions.ts, packages/ai/src/providers/openai-responses.ts, packages/ai/src/providers/mistral.ts. Evidence limit: SDK default-header merging may already be safe; constructor arguments do not establish the final wire header set. Read-only intake; no reproduction/test execution or confirmed Pi defect is claimed. Preserve documented extensibility, Python callers, state, selected provider/account and existing live task ownership.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Explicit model/caller Authorization headers result in one effective case-insensitive authorization field on compatible provider requests.
- [ ] #2 Capture actual local outgoing requests with differently cased explicit headers and default-auth controls; retain the selected explicit value without logging credentials.
- [ ] #3 Record exact source/fixture evidence and classify already safe, architecture-specific N/A, or demonstrated defect with finite separately reviewable repair scope; do not implement based on source resemblance alone.
<!-- AC:END -->
