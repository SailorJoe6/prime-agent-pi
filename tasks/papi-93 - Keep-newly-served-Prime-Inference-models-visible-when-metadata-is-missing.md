---
id: PAPI-93
title: Keep newly served Prime Inference models visible when metadata is missing
status: In Design
assignee: []
created_date: '2026-12-07T17:11:00Z'
labels: []
milestone: m-8
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.7
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/e955fba0803be8450ade01644e3d8082052ae763/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/compare/51f4ce239eb087b742ace5b17c0c7548550e8677...e955fba0803be8450ade01644e3d8082052ae763
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/ca6ffe9a1a06e98fe3e925f146bb1bde8a4930ae
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/57958b4f254b9342522b2b37c0836e0e3a1f4856
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/prime-inference-model-catalog.ts#L38-L99
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/test/prime-inference-model-catalog.test.ts
documentation:
  - doc-2
  - docs/product-contract.md
type: bug
ordinal: 93000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream v0.10.7, not an earlier model-catalog milestone. Pi e5c4410a5555fec75e1410d86511af48abe0cbdc already parses priced specs:null rows in packages/ai/src/prime-inference-model-catalog.ts, and known rows can use bundled templates. But coding-agent/src/core/prime-inference-model-catalog.ts:50 drops every unknown row without complete metadata; :97-98 count only bundled-ID matches for coverage, unlike the released total-built-row coverage floor. Existing test/prime-inference-model-catalog.test.ts explicitly expects a full set of new full-spec IDs to be rejected and omits internal/incomplete. Restore served-row usability without treating thin/degraded catalogs as authoritative or granting private access. PAPI-43 owns ordinary account grants, not metadata completeness; coordinate rather than duplicating its grant rules. Follow docs/product-contract.md, preserve public extension/state/auth contracts.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A representative accepted live roster retains valid priced unknown null-spec rows with conservative 131072 context / 32768 output, text-only capabilities unless known metadata supplies more; known templates retain their correct limits; max output is clamped to context.
- [ ] #2 A full roster of newly served IDs can replace last-good catalog even without bundled-ID matches, while empty/thin/invalid responses retain last-good state. Explicit private-lane minima and actual auth eligibility remain intact.
- [ ] #3 Offline public-boundary catalog/picker/discovery fixtures demonstrate visibility and actual resolved model metadata; explicitly no-tool routes cannot become launchable sessions merely through the new fallback. Preserve credentials, team isolation and existing extension overrides.
<!-- AC:END -->
