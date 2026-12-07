---
id: PAPI-85
title: Escape read line ranges in exported session HTML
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/e77e2dbcc843e7e6e0217d3dea7de95e1cde79b3
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/export-html/template.js
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: bug
ordinal: 85000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable v0.10.4 #4039. Pi core/export-html/template.js:860 retains the exact unescaped startLine/endLine HTML interpolation fixed upstream. The nearby path escaping does not protect this span. A saved transcript with untrusted malformed tool args reaches the supported export renderer. Source-confirmed analogous issue; no exploit, executable payload or runtime reproduction was run.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A benign markup sentinel in saved read-tool offset/range arguments renders literally in the exported HTML rather than becoming markup.
- [ ] #2 Normal numeric offsets and ranges retain their existing displayed values; path and other argument escaping stay intact.
- [ ] #3 The offline export-boundary regression fails with unescaped range interpolation.
<!-- AC:END -->
