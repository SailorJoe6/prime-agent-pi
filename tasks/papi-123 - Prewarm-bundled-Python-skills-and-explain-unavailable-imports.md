---
id: PAPI-123
title: Prewarm bundled Python skills and explain unavailable imports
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/727a6e795080b7911e87772e8e6f523b8ca1de26
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/2a2f53d1d45ec85eac74e045769e09d961e8e33f
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/e7173a70a7685bf4ea1d5216f8755686a8b43b47
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: feature
ordinal: 123000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream boundary: v0.10.5 033eea1705c5ae953fe7cd7a5e7e7c45317e0dfe -> v0.10.6 51f4ce239eb087b742ace5b17c0c7548550e8677. Actual Pi assessment HEAD: e5c4410a5555fec75e1410d86511af48abe0cbdc.

Full Pi kernel/bootstrap-cli.ts calls ensureKernelPython() with no skills; full bootstrap.ts explicitly treats no-skill callers as base-only. Missing skill imports are reported, but runtime substitute behavior not fully reviewed.

Prewarm selected bundled skills in installer bootstrap; unavailable preimport and explicit import should raise actionable RuntimeError with original import error, not AttributeError/ModuleNotFoundError. Preserve override interpreter behavior.

Follow docs/product-contract.md: preserve public v0.9.8 extensibility, Orca/Prime Claw, Python-first execution and existing user state; adapt behavior, not Rust internals. This is research/intake, not completion evidence. No tests or runtime probes ran in this pass.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Installer prewarm makes bundled Python skills ready for first session.
- [ ] #2 Unavailable skill access through either import path reports name and cause without silently using shadow packages.
<!-- AC:END -->
