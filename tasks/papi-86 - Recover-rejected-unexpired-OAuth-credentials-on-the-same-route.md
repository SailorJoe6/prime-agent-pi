---
id: PAPI-86
title: Recover rejected unexpired OAuth credentials on the same route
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/dad2232cccd8e039b317a6f70976c1691260953c
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/auth-storage.ts
  - PAPI-56
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 86000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable v0.10.4 #4041. PAPI-56 explicitly excludes rejection retry and targets .3 live next-request renewal. Pi auth-storage.ts:1118 refreshes on expiry and :1022 returns an unexpired token under the lock. Generic auth retry and login guidance do not establish forced refresh of a rejected token. Investigate the actual request boundary before claiming a reproduced bug; implement only if the missing path is demonstrated in a separate authorized repair phase.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A faux request rejects an unexpired selected-account OAuth revision and records whether Pi refreshes that rejected revision and retries once with the replacement.
- [ ] #2 If repair is needed, a peer-newer credential is not overwritten and rejection/refresh refusal produces redacted provider-specific login guidance without changing provider or account.
- [ ] #3 Cancellation and second rejection stop without repeated forced refresh; ordinary .3 live credential renewal remains independent.
- [ ] #4 Record exact source and offline evidence, and file/specify the demonstrated repair before implementation if this remains investigation-only.
<!-- AC:END -->
