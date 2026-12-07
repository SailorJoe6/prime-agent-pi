---
id: PAPI-172
title: Keep cross-session machine overview caches scoped to live ownership
status: In Design
assignee: []
created_date: '2026-12-07T17:23:00Z'
labels: []
milestone: m-7
dependencies:
  - PAPI-148
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.6
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/51f4ce239eb087b742ace5b17c0c7548550e8677/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/223af1e430d472a51f01b762b1ae77d015c04f92
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/45ca05cfbd30d299bef193464ffabbca771c0fbb
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/23dab0e5e2d8abefcad31c8caafeb0c3bfe9f192
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 172000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream boundary: v0.10.5 033eea1705c5ae953fe7cd7a5e7e7c45317e0dfe -> v0.10.6 51f4ce239eb087b742ace5b17c0c7548550e8677. Actual Pi assessment HEAD: e5c4410a5555fec75e1410d86511af48abe0cbdc.

Pi factory/daemon roster cache paths need full comparison; PAPI-31 paging and PAPI-66 navigation do not prove this new overview contract.

Compare read-only non-arming peek, invalidate late rows on passivation/re-admission/worker or hosted-session generation change, keep machine markers if graph fetch fails. Scope list --all to requested folder/default ledger while machine overview discovers roster roots; dedupe resident/saved rows and return useful partial list with warnings.

Follow docs/product-contract.md: preserve public v0.9.8 extensibility, Orca/Prime Claw, Python-first execution and existing user state; adapt behavior, not Rust internals. This is research/intake, not completion evidence. No tests or runtime probes ran in this pass.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Late peeks from prior residency never restamp/revive dead rows or clear current request state.
- [ ] #2 Ordinary list and cross-session overview retain their distinct folder scopes, dedupe and partial-failure behavior.
<!-- AC:END -->
