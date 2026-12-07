---
id: PAPI-96
title: Finish Prime login with the fresh catalog and a valid onboarding model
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/57958b4f254b9342522b2b37c0836e0e3a1f4856
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/2a4122afa90aadae50472dd1baec7ed56c25a6ec
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/modes/interactive/auth-flows.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/modes/interactive/interactive-mode.ts#L9729-L9777
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/prime-inference-model-selection.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/model-registry.ts#L1144-L1160
documentation:
  - doc-2
  - docs/product-contract.md
type: bug
ordinal: 96000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable v0.10.7 #4345 login refresh and #4359 onboarding. Pi e5c4410a5555fec75e1410d86511af48abe0cbdc auth-flows.ts completePrimeInferenceLogin saves key then team, closes dialog, and calls refresh/onAuthChanged. Interactive onAuthChanged fetches daemon catalog/state, but ModelRegistry.refreshModelCatalog returns after refreshAvailableModels starts a background public PI fetch; the auth-change schedule refreshes provider/default catalog only. Therefore waiting for onAuthChanged does not prove the just-written credentialed PI fetch settled. prepareForModelSelectionAfterLogin uses available.find(...) ?? localRegistry.find(...) and emits an unavailable GLM error when no current model; stale compiled default can be selected despite daemon absence. There is useful partial behavior: already-selected model is not forcibly replaced and state/footer refresh exists. Investigate exact first-run daemon no-model sentinel/current-model path before asserting it always reproduces. PAPI-43 grant refresh and PAPI-56 next-request credential renewal do not cover this login-completion outcome. Follow docs/product-contract.md; no auth-route change or automatic runtime restart.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A fresh-home fixture that started without credentials completes Prime login only after an appropriate bounded credentialed model refresh under the newly saved key and final selected team has settled; catalog/picker immediately expose valid returned public and entitled private models without restart/hourly tick. Superseded credentials and failed refresh cannot publish another account view.
- [ ] #2 At actual first-run onboarding/normal login boundaries, apply the preferred Prime default only when the authoritative current catalog offers it. When absent, do not attempt a stale compiled default or report a spurious Model not found error; preserve and display the actual current eligible model, or a truthful no-model outcome if none exists.
- [ ] #3 Preserve existing selected models and saved user defaults unless selection was requested; an automatic onboarding fallback must not overwrite the saved default. Cover catalog failure, absent/present preferred model, account/team switch and cancelled/reset login with deterministic boundary fixtures. Record exact current-model sentinel and persistence paths examined.
<!-- AC:END -->
