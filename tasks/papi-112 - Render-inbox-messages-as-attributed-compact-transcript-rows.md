---
id: PAPI-112
title: Render inbox messages as attributed compact transcript rows
status: In Design
assignee: []
created_date: '2026-12-07T17:22:00Z'
labels: []
milestone: m-7
dependencies:
  - PAPI-110
  - PAPI-111
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.6
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/51f4ce239eb087b742ace5b17c0c7548550e8677/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/783acb5d72a9b23f97fa4a793a67d421b3ec402d
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/798d97032a3ec6d70142cc75c0420cb2b260f194
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/5928c809c4d6a13fd8e6664e573ef05f3fe18573
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/2c00fd5e2e3bcf362c284a628efa3aefafe7edff
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/10ea0d799e9e0585ba96695347c115bf016d3890
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: feature
ordinal: 112000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream boundary: v0.10.5 033eea1705c5ae953fe7cd7a5e7e7c45317e0dfe -> v0.10.6 51f4ce239eb087b742ace5b17c0c7548550e8677. Actual Pi assessment HEAD: e5c4410a5555fec75e1410d86511af48abe0cbdc.

Pi has no inbox card surface; core/tools/ipython.ts and interactive/components/ipython-cell.ts are adaptation leads. PAPI-34 covers collapsed command summaries only.

Show returned inbox messages in Python cards, attributed machine envelope instead of user input, internal queue count, collapsible counter runs, no heartbeat blank padding, and one-line expandable background-cell/factory summaries. Preserve custom message/TUI extension APIs.

Follow docs/product-contract.md: preserve public v0.9.8 extensibility, Orca/Prime Claw, Python-first execution and existing user state; adapt behavior, not Rust internals. This is research/intake, not completion evidence. No tests or runtime probes ran in this pass.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Read messages appear once in attributed Python/transcript rows, not as user messages.
- [ ] #2 Counter/cell/factory summaries expand by configurable action or click and preserve rich output.
- [ ] #3 Queue preview hides internal notice payloads without hiding user messages.
<!-- AC:END -->
