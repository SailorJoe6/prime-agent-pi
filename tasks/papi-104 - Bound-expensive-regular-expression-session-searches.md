---
id: PAPI-104
title: Bound expensive regular-expression session searches
status: In Design
assignee: []
created_date: '2026-12-07T17:22:00Z'
labels: []
milestone: m-7
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.6
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/51f4ce239eb087b742ace5b17c0c7548550e8677/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/0ffe40c9e6028d2c6d579734497051898dbdea47
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 104000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream boundary: v0.10.5 033eea1705c5ae953fe7cd7a5e7e7c45317e0dfe -> v0.10.6 51f4ce239eb087b742ace5b17c0c7548550e8677. Actual Pi assessment HEAD: e5c4410a5555fec75e1410d86511af48abe0cbdc.

Pi full read modes/agents-view/session-view-search.ts directly constructs new RegExp(pattern, "i") then text.search(parsed.regex). Upstream fancy-regex limits are Rust-specific, but Pi regex denial-of-service applicability is not settled.

Assess pathological compile/match inputs in Pi search without reproducing Rust implementation. Released fix bounds recursive compile programs and variable-lookbehind delegate memory and fixes a backtrack-limit loop.

Follow docs/product-contract.md: preserve public v0.9.8 extensibility, Orca/Prime Claw, Python-first execution and existing user state; adapt behavior, not Rust internals. This is research/intake, not completion evidence. No tests or runtime probes ran in this pass.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Record which released problematic patterns are invalid, cheap or hazardous in JavaScript.
- [ ] #2 Any analogous UI-blocking search is bounded/isolated while normal re: queries remain available.
<!-- AC:END -->
