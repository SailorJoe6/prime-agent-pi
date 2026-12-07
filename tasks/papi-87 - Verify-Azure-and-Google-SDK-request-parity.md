---
id: PAPI-87
title: Verify Azure and Google SDK request parity
status: In Design
assignee: []
created_date: '2026-12-07T17:10:00Z'
labels: []
milestone: m-2
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.2
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/ea9d9602ec0938d9e454e8963107cd85af1565c6/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/ec81bfa2168f278974daa88301a8aad368903632
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/fce76223036e20dd6ddb750f37a6952b7ee3a505
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/ai/src/providers/azure-openai-responses.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/ai/src/providers/google.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/ai/src/providers/google-vertex.ts
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 87000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable .2 #3748/#3737. Inventory compared Azure SDK inputs and Google text-vs-content API shapes, which does not establish final wire validity. Determine this supported-path outcome using current locked SDK serializers, not model memory or live endpoints.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Offline captured Azure requests establish v1/custom-base path, api-version query and deployment model placement.
- [ ] #2 Offline Google and Vertex requests establish valid system-instruction content shape through actual SDK serialization.
- [ ] #3 Record exact Pi source/SDK inputs and either safe evidence or a narrowly scoped repair proposal for each observed invalid request; do not infer a bug from SDK input differences alone.
<!-- AC:END -->
