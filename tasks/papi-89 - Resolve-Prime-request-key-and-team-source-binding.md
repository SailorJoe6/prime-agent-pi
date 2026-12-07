---
id: PAPI-89
title: Resolve Prime request key and team source binding
status: In Design
assignee: []
created_date: '2026-12-07T17:10:00Z'
labels: []
milestone: m-4
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.4
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/8980e66f2f07762d62a6c1d73b347a4cac5275cc/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/34d5d0404e059d70984097c802376a75d0c45b42
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/auth-storage.ts
  - PAPI-43
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 89000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable .4 #4045. Pi auth-storage.ts:1242–1258 intentionally preserves saved team selection across environment/runtime key overrides, opposite the released same-source invariant. PAPI-43 excludes this pairing issue. This is a compatibility investigation, not authority to remove intentional Pi behavior.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Capture request/catalog headers for environment, runtime and saved key/team combinations using synthetic accounts, including teamless keys.
- [ ] #2 Identify documented Pi integration expectations and compare them with the .4 same-source request invariant.
- [ ] #3 Publish a finite behavior specification if adaptable; bring a demonstrated unavoidable compatibility break to Joe before implementation. No implicit team/account/provider switch.
<!-- AC:END -->
