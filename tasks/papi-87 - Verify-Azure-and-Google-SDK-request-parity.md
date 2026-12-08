---
id: PAPI-87
title: Verify Azure and Google SDK request parity
status: In Design
assignee: []
created_date: '2026-12-07T17:10:00Z'
updated_date: '2026-12-08T17:05:00Z'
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

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-12-08 daily intake source recheck at Pi fe5c8d6a9d07e5f2a330c0162bb85c09ccfa9ae8 (read-only; no fixtures, tests or provider calls). Locked and installed SDK versions agree: openai 6.47.0; @google/genai 1.52.0. This narrows uncertainty; it does not close any acceptance criterion.

Azure: packages/ai/src/providers/azure-openai-responses.ts:39-45,151-206,227-250 selects deployment, normalizes recognized resource roots to /openai/v1, defaults apiVersion to v1, constructs AzureOpenAI and puts selected deployment in body.model. node_modules/openai/src/resources/responses/responses.ts:107-117 posts /responses; src/azure.ts:97,128-166 supplies default api-version and excludes /responses from deployment-path rewriting. src/client.ts:666-687 joins baseURL/path and merges queries; src/internal/request-options.ts:94 JSON-stringifies body. Static normal resource URL therefore derives to /openai/v1/responses?api-version=v1, deployment in body.model. The Pi comment about SDK-appended deployments is not accurate for Responses, but this establishes no invalid request. Query-free custom base B derives to B/responses; query/fragment-bearing bases need a fixture if claimed supported.

Google/Vertex: google.ts:365-369 and google-vertex.ts:453-457 pass sanitized nonempty systemPrompt as config.systemInstruction string, omitting it for an empty prompt. @google/genai/dist/node/index.mjs:3019-3073 converts string to Content with role user and text parts; :9959-9966,10126-10133 applies this to systemInstruction for MLDev and Vertex; :10320-10345 supplies the top-level body parent; :15128-15188 serializes then JSON-stringifies before requestStream. Static normal output is top-level systemInstruction:{role:'user',parts:[{text:sanitizedPrompt}]}, not a string or generationConfig member. Caller onPayload replacements remain independent overrides. String-vs-Content SDK input alone is not a defect.

Still required by the unchanged ACs: disposable offline captures through actual Pi entrypoints and SDK dispatch for default/custom Azure URLs, explicit apiVersion/deployment/map inputs, and nonempty/omitted Google and Vertex system instructions. Inspect custom path/trailing slash and query-bearing base only within supported claims. Source-derived shapes are not captured wire fixtures or live API validation. Propose a repair only for a demonstrated supported-path mismatch.
<!-- SECTION:NOTES:END -->
