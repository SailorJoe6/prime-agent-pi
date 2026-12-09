---
id: PAPI-81
title: Accept equivalent trailing-slash MCP OAuth issuers
status: Done
assignee: []
created_date: '2026-12-07T17:10:00Z'
updated_date: '2026-12-09T19:24:00Z'
labels: []
milestone: m-2
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.2
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/ea9d9602ec0938d9e454e8963107cd85af1565c6/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/65e97e8242069dc357afae785a3d29da79a5d1e0
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/ai/src/mcp/oauth.ts
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: bug
ordinal: 81000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable v0.10.2 (#3761). At Pi e5c4410a, packages/ai/src/mcp/oauth.ts:224 compares protected-resource authorization-server metadata issuer strings exactly; line 364 selects this path. Thus the released single-trailing-slash equivalence is missing on configured MCP OAuth. Source-confirmed difference, not runtime-reproduced in this read-only audit. PAPI-48 fixed callbacks and PAPI-49 Google consent do not cover it. Preserve origin/path/query and resource binding security.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Offline protected-resource discovery accepts one trailing-slash difference in either direction, including a tenant path.
- [x] #2 Different origin/path/query and extra slash variants remain rejected; supported login uses the accepted metadata without changing credential or audience binding.
- [x] #3 The focused regression fails without the equivalence behavior and existing OAuth controls remain valid.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Scope the compatibility change to the protected-resource-selected issuer check in `packages/ai/src/mcp/oauth.ts`. On Pi `ff4067c3b47c2d0adaa3764a13de6f6218e36656`, that path still requires literal equality; v0.10.2 / #3761 documents accepting only a single trailing slash difference. Keep exact matches accepted; also accept the single trailing-slash spelling in either direction, including tenant paths. Compare the original issuer strings without general URL normalization. Keep all other origin, path, query and extra-slash mismatches rejected. Leave discovery order, origin-only behavior, endpoint validation, selected issuer spelling, resource indicator, credential and audience binding, and refresh equality unchanged. No new fallback, dependency or framework.
2. Extend the existing `packages/ai/test/mcp-oauth.test.ts` suite using its supported login entry point and offline fixtures. Exercise protected-resource metadata and authorization-server discovery, covering both directions and tenant paths; verify login uses the accepted metadata while the advertised issuer, resource, credential and audience binding stay the same as for exact-match metadata. Cover fail-closed origin/path/query/extra-slash mismatches without alternate-server selection or credential exchange. Use synthetic data only, with no live OAuth, browser or provider traffic, account state, or real credentials.
3. When execution is separately authorized, demonstrate the focused positive regression fails specifically with strict equality, then passes with the narrow comparison restored; rerun the full existing MCP OAuth suite and repository checks. Record bounded offline results and add the ordinary AI changelog fragment for the user-visible fix. Keep later placement DIRECT; this plan does not authorize implementation or live validation.
<!-- SECTION:PLAN:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Published on main at 8701e1931a20e71ee2f9c86e3de489efb270054a (tree 48c77b85659a246cb4c7e70255a4a35dfbded9bd). Protected-resource-selected MCP OAuth discovery accepts only a single terminal issuer-path slash difference in either direction, including tenant paths. Exact matches remain accepted; other origin/path/query/extra-slash mismatches remain rejected. Discovery order and resource, selected issuer, credential, audience, and refresh binding remain unchanged. Offline supported-login regression: four expected compatibility failures and five passing controls under strict equality; with the fix, 56/56 MCP OAuth tests and npm run check passed. Independent review inspected the candidate and evidence without rerunning tests. Evidence: /Users/jlanders/.prime/agent/session-artifacts/01a20f77-07d4-756a-a66f-a73feeea8125/papi81-mcp-oauth-issuer/candidate-review.json (SHA-256 35bfdd5f0e80610392957b08955a4050a52ea2a010f703eebe9838a96764852d). No live OAuth, activation, release, or full parity claim.
<!-- SECTION:FINAL_SUMMARY:END -->
