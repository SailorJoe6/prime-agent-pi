---
id: PAPI-91
title: Verify Python imports follow selected skill source
status: In Design
assignee: []
created_date: '2026-12-07T17:10:00Z'
labels: []
milestone: m-5
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.5
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/033eea1705c5ae953fe7cd7a5e7e7c45317e0dfe/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/b144261510b985ff12fdac7569630234584a950c
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/kernel/bootstrap.ts
  - PAPI-10
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 91000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable .5 #4084. Pi kernel bootstrap syncs selected skills with path-keyed editable installs; this alone does not prove removal of a displaced distribution exposing the same Python import. Inventory leaves source switching unresolved. Preserve Pi same-name override precedence.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Disposable bundled→override→bundled fixtures observe the selected marker and module origin in a fresh kernel at each switch.
- [ ] #2 Cover matching and distinct distribution names that expose the same import, and preserve unrelated distributions.
- [ ] #3 Publish either exact safe evidence or a finite reproduced repair; no live skill installation, precedence reversal or real-user venv mutation.
<!-- AC:END -->
