---
id: PAPI-87
title: Verify Azure and Google SDK request parity
status: Done
assignee: []
created_date: '2026-12-07T17:10:00Z'
updated_date: '2026-12-09T18:40:00Z'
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
- [x] #1 Offline captured Azure requests establish v1/custom-base path, api-version query and deployment model placement.
- [x] #2 Offline Google and Vertex requests establish valid system-instruction content shape through actual SDK serialization.
- [x] #3 Record exact Pi source/SDK inputs and either safe evidence or a narrowly scoped repair proposal for each observed invalid request; do not infer a bug from SDK input differences alone.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Establish the offline baseline for the current Pi revision. Record commit/tree, exact adapter and fixture inputs, package-lock identity, and the resolved installed SDK versions (orientation: openai 6.47.0, @google/genai 1.52.0). Use the real Pi stream entrypoints and untouched SDK request serialization. Reuse the existing module suites and fixture models where practical; capture method, final URL, and serialized request body at fetch, without forwarding, and return a minimal deterministic stream response. Use synthetic inputs and keys, isolate and restore env and globals, and block real egress and credential discovery. For Vertex project/location, stub only the auth-header boundary if needed; keep the real Vertex request path and body converter. Constructor/create mocks and onPayload are not evidence.

2. Capture the supported request cases. For Azure Responses, cover resource-name default, documented resource roots and /openai/v1 normalization, a custom path with and without trailing slash, default and explicit API versions, and model-id fallback, map, and explicit deployment precedence. Assert final POST path, api-version and deployment in JSON body.model (not a legacy deployment path). Include query/fragment-bearing custom bases only where support is documented; constructor-only fixtures do not establish that contract. For Gemini Developer API and Vertex, send the same synthetic prompt with a lone surrogate and a valid Unicode pair, then a separate empty prompt. Assert actual top-level systemInstruction Content with the sanitized text in parts (not a string or nested in generationConfig), ordinary user contents kept separate, and no systemInstruction for empty. Cover Vertex project/location with isolated auth, and the supported key route if needed to distinguish serializer behavior; do not infer auth or other endpoint parity.

3. Run the focused offline captures from packages/ai under the locked environment and record the command/results and a case table: exact inputs, redacted URL/JSON evidence, source/SDK versions, expected contract, and safe or invalid disposition per supported case. Distinguish fixture failure or uncaptured scope from an invalid request. Existing notes are source reasoning only. Propose only a narrow, reviewable repair for a demonstrated mismatch; do not change production, dependencies, provider selection or fallback as part of this spike. No live service acceptance, full parity, release or packaging claim.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-12-08 daily intake source recheck at Pi fe5c8d6a9d07e5f2a330c0162bb85c09ccfa9ae8 (read-only; no fixtures, tests or provider calls). Locked and installed SDK versions agree: openai 6.47.0; @google/genai 1.52.0. This narrows uncertainty; it does not close any acceptance criterion.

Azure: packages/ai/src/providers/azure-openai-responses.ts:39-45,151-206,227-250 selects deployment, normalizes recognized resource roots to /openai/v1, defaults apiVersion to v1, constructs AzureOpenAI and puts selected deployment in body.model. node_modules/openai/src/resources/responses/responses.ts:107-117 posts /responses; src/azure.ts:97,128-166 supplies default api-version and excludes /responses from deployment-path rewriting. src/client.ts:666-687 joins baseURL/path and merges queries; src/internal/request-options.ts:94 JSON-stringifies body. Static normal resource URL therefore derives to /openai/v1/responses?api-version=v1, deployment in body.model. The Pi comment about SDK-appended deployments is not accurate for Responses, but this establishes no invalid request. Query-free custom base B derives to B/responses; query/fragment-bearing bases need a fixture if claimed supported.

Google/Vertex: google.ts:365-369 and google-vertex.ts:453-457 pass sanitized nonempty systemPrompt as config.systemInstruction string, omitting it for an empty prompt. @google/genai/dist/node/index.mjs:3019-3073 converts string to Content with role user and text parts; :9959-9966,10126-10133 applies this to systemInstruction for MLDev and Vertex; :10320-10345 supplies the top-level body parent; :15128-15188 serializes then JSON-stringifies before requestStream. Static normal output is top-level systemInstruction:{role:'user',parts:[{text:sanitizedPrompt}]}, not a string or generationConfig member. Caller onPayload replacements remain independent overrides. String-vs-Content SDK input alone is not a defect.

Still required by the unchanged ACs: disposable offline captures through actual Pi entrypoints and SDK dispatch for default/custom Azure URLs, explicit apiVersion/deployment/map inputs, and nonempty/omitted Google and Vertex system instructions. Inspect custom path/trailing slash and query-bearing base only within supported claims. Source-derived shapes are not captured wire fixtures or live API validation. Propose a repair only for a demonstrated supported-path mismatch.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Offline evidence-only verification at unchanged Pi ff4067c3b47c2d0adaa3764a13de6f6218e36656 (tree 91623e0c4864465135261bb58db2b27f04c449e6), with locked and installed openai 6.47.0, @google/genai 1.52.0, and google-auth-library 10.6.2. All 12 real SDK-serialized requests captured at non-forwarding fetch matched the tested contract: six Azure Responses URL/API-version/body-deployment cases and nonempty sanitized top-level Content or empty omission on built-in Gemini, Vertex project/location, and Vertex API-key routes. Vertex project/location stubbed only auth headers. The first run had two Gemini URL assertion failures because the synthetic base omitted /v1beta; using the actual generated built-in model corrected both. Independent review inspected the captures and evidence. No supported-path mismatch or repair proposal within this matrix. Evidence: /Users/jlanders/.prime/agent/session-artifacts/01a20f77-07d4-756a-a66f-a73feeea8125/papi87-sdk-wire/evidence.json (SHA-256 9a798be61d164eeaaec8d9917445c25ffe97c87f51498fc5cafa23acee9bb3c4). No live service or auth acceptance, undocumented query/fragment or arbitrary custom Gemini base coverage, all-route/full parity, release, or packaging claim. No source or CI change and no merge.
<!-- SECTION:FINAL_SUMMARY:END -->
