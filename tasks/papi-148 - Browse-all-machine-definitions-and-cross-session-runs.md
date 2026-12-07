---
id: PAPI-148
title: Browse all machine definitions and cross-session runs
status: In Design
assignee: []
created_date: '2026-12-07T17:23:00Z'
labels: []
milestone: m-7
dependencies:
  - PAPI-14
  - PAPI-66
  - PAPI-142
  - PAPI-145
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.6
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/51f4ce239eb087b742ace5b17c0c7548550e8677/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/223af1e430d472a51f01b762b1ae77d015c04f92
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/45ca05cfbd30d299bef193464ffabbca771c0fbb
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/2e5d856ea23d76ec570bed43c515578baa42e9a4
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/48246141c6a7d8e9855d0a555024cc9895eb8129
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/82c758142ec6aaac9b8aaf639b73fa5d1c40fa2f
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/8f74871ac5393402da3ad386e4f8ba84eca1f14e
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/4bf10f811c6872a57c028513aaefda31386abe7e
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/5105499637f588d34fa60d7a3730ef13ed8b9a68
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: feature
ordinal: 148000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream boundary: v0.10.5 033eea1705c5ae953fe7cd7a5e7e7c45317e0dfe -> v0.10.6 51f4ce239eb087b742ace5b17c0c7548550e8677. Actual Pi assessment HEAD: e5c4410a5555fec75e1410d86511af48abe0cbdc.

Pi interactive/components/factory-page.ts and PAPI-14/66 cover prior run controls/navigation. Full newer page compare remains; do not reopen those older tasks as .6 completion.

Show bundled/personal/directory library, all sessions active runs with owner-only controls and read-only foreign rows, 20 newest own finished runs, diagram/params/node files/mermaid, live glyph ordering/counts and dock/agents links. Opening library must not rearm runs; node fetch uses long-request bound; late drill-ins do not corrupt return list, node waits for run discovery and self-loop highlights.

Follow docs/product-contract.md: preserve public v0.9.8 extensibility, Orca/Prime Claw, Python-first execution and existing user state; adapt behavior, not Rust internals. This is research/intake, not completion evidence. No tests or runtime probes ran in this pass.

Additional .6 baseline details: same-session rebind preserves page; nested instance index survives clipping; joins highlight independent of source order, back-edge label only for fired edge; empty graphs render empty; files scroll at actual drawn width incl error row; missing run shows loading and Esc destination; spec-less node settles files; compound mermaid shapes and self-loop labels have correct geometry.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Definitions and nested runs show correct owner/live/finished state and navigation preserves selection.
- [ ] #2 Foreign runs remain read-only; browsing never resumes interrupted work.
- [ ] #3 Delayed node/run/drill-in results and mermaid/self-loop rendering follow actual selected page.
<!-- AC:END -->
