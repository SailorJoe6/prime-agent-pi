---
id: PAPI-108
title: Accept current slash text and replace its argument correctly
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/b5d653f755e0554c5e4fdab533db121db5e818b9
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/075e5961b1396de1d1bcfbe79924a5149c631be4
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/docs/product-contract.md
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/tui/src/autocomplete.ts
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 108000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream boundary: v0.10.5 033eea1705c5ae953fe7cd7a5e7e7c45317e0dfe -> v0.10.6 51f4ce239eb087b742ace5b17c0c7548550e8677. Actual Pi assessment HEAD: e5c4410a5555fec75e1410d86511af48abe0cbdc.

Pi source leads: packages/tui/src/autocomplete.ts, components/editor.ts and test/autocomplete-command-arguments.test.ts. Applicable full source comparison remains.

Compare suggestion acceptance and stale-menu Enter behavior; selected slash arguments replace typed arguments, while forced file-path completion replaces only the path token.

Follow docs/product-contract.md: preserve public v0.9.8 extensibility, Orca/Prime Claw, Python-first execution and existing user state; adapt behavior, not Rust internals. This is research/intake, not completion evidence. No tests or runtime probes ran in this pass.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Argument suggestions do not produce /tier de default.
- [ ] #2 Forced path suggestions retain surrounding arguments.
- [ ] #3 Enter immediately after fast typing submits the current command, not stale menu selection.
<!-- AC:END -->
