---
id: PAPI-95
title: Choose a live served model when the configured Prime default is unavailable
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/64600b83746a148aea4913204d2f456a40093af4
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/2a4122afa90aadae50472dd1baec7ed56c25a6ec
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/model-resolver.ts#L200-L228
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/model-resolver.ts#L660-L688
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/model-registry.ts
documentation:
  - doc-2
  - docs/product-contract.md
type: bug
ordinal: 95000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable v0.10.7 #4345/#4352 and unauthenticated-startup portion of #4359. Pi e5c4410a5555fec75e1410d86511af48abe0cbdc model-resolver.ts:660-675 reconstructs absent public saved IDs on a provider template, so a known unserved ID survives. findPreferredDefaultModel(:200-228) goes from catalog/compiled default directly to per-provider defaults, with no first-live Prime preference. Registry live Prime state is private and not an exposed credential-proven default input. PAPI-41 Done handles fresh scoped private-default readiness/explanation, not these public live-chain rules; do not reopen or dilute it. Unauthenticated startup caller equivalence remains unresolved: shared findInitialModel returns undefined, and complete caller fallback paths were not audited in this research. Resolve that bounded question as part of startup adaptation, not an exclusion. Preserve explicit/saved restore precedence, scopes, installed transports and Pi catalog-defined preferred-default behavior under docs/product-contract.md.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 When a credentialed live roster proves a public saved default absent, select the first live same-provider model and prefer its configured twin, preserving endpoint/compat overrides; surface and record the actual fallback through existing opening/history mechanisms. Without live evidence, preserve provider-template behavior. Private entitlement misses use normal eligible fallback, never arbitrary unauthorized live models.
- [ ] #2 With no saved default and preferred Prime model absent, a live eligible Prime model wins before another provider default in interactive/daemon and headless paths. Explicit provider/model/scope and restored session choices retain precedence; no compiled or foreign-account roster may masquerade as live.
- [ ] #3 Trace and fixture unauthenticated startup at each supported entry boundary: show preferred default rather than arbitrary catalog order where Pi has the same startup-model display/selection surface, without claiming authentication or sending a request. Record any architectural mismatch with precise evidence and an explicit bounded remaining gap, rather than silently declaring equivalence.
<!-- AC:END -->
