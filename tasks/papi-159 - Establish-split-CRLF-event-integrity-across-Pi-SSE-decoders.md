---
id: PAPI-159
title: Establish split-CRLF event integrity across Pi SSE decoders
status: In Design
assignee: []
created_date: '2026-12-07T17:23:00Z'
labels: []
milestone: m-7
dependencies:
  - PAPI-73
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.6
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/51f4ce239eb087b742ace5b17c0c7548550e8677/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/dadffb7842bd93287a3a31b12784bf10b60d77b4
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/9c12556e8804acf405330ec9025d3d8b44d4d868
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 159000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream boundary: v0.10.5 033eea1705c5ae953fe7cd7a5e7e7c45317e0dfe -> v0.10.6 51f4ce239eb087b742ace5b17c0c7548550e8677. Actual Pi assessment HEAD: e5c4410a5555fec75e1410d86511af48abe0cbdc.

Full Pi openai-completions.ts uses OpenAI SDK; its own closeAtCompletionMarker tracks skipLf across chunks, so exact Rust bug is not automatic. Other provider/SDK decoders still require full comparison. PAPI-73 terminal EOF fix is distinct.

Assess split CRLF and lone terminal CR in each applicable SSE route; no premature blank event dispatch, dropped joined text or delayed final payload. Prefer SDK evidence when it owns framing.

Follow docs/product-contract.md: preserve public v0.9.8 extensibility, Orca/Prime Claw, Python-first execution and existing user state; adapt behavior, not Rust internals. This is research/intake, not completion evidence. No tests or runtime probes ran in this pass.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Split CR/LF across chunks yields one line ending and intact multiline data on relevant routes.
- [ ] #2 Held final CR flushes at EOF; record route-specific existing parity versus actual changes.
<!-- AC:END -->
