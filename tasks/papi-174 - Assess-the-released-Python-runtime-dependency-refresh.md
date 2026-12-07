---
id: PAPI-174
title: Assess the released Python runtime dependency refresh
status: In Design
assignee: []
created_date: '2026-12-07T17:23:00Z'
labels: []
milestone: m-7
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.6
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/51f4ce239eb087b742ace5b17c0c7548550e8677/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/4c66e777534c76a0aa9ef0752f15d95bf641e260
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/docs/product-contract.md
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/prime-agent-runtime/pyproject.toml
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 174000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream boundary: v0.10.5 033eea1705c5ae953fe7cd7a5e7e7c45317e0dfe -> v0.10.6 51f4ce239eb087b742ace5b17c0c7548550e8677. Actual Pi assessment HEAD: e5c4410a5555fec75e1410d86511af48abe0cbdc.

Pi prime-agent-runtime/pyproject.toml, uv.lock and packaged dependency environment require source comparison; Cargo-only changes do not automatically apply. No dependencies were installed or checked at runtime.

Scope to exact .6 Python changes: anyio 4.14.2->4.16.0, click 8.4.2->8.5.0, colorama 0.4.6->None, cryptography 50.0.0->50.0.2, httpcore2 2.12.0->2.16.0, httpx2 2.12.0->2.16.0, idna 3.19->3.20, pycparser 3.0->3.12, pydantic 2.13.4->2.14.3, pydantic-core 2.46.4->2.50.4, python-multipart 0.0.32->0.0.33, rpds-py 2026.6.3->2026.9.1, sse-starlette 3.4.8->3.6.0, starlette 1.6.0->1.10.0, truststore 0.10.4->0.10.5, typing-inspection 0.4.4->0.4.5, tyro 1.0.15->1.0.17, uvicorn 0.52.4->0.54.0. Determine applicable fixes/security/behavior on Pi supported paths; update only justified dependencies under release-age policy and preserve Python API/state compatibility. Rust locks alone are not a Pi feature requirement.

Follow docs/product-contract.md: preserve public v0.9.8 extensibility, Orca/Prime Claw, Python-first execution and existing user state; adapt behavior, not Rust internals. This is research/intake, not completion evidence. No tests or runtime probes ran in this pass.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Record each exact Python package delta as applicable change, already satisfied or concrete non-applicable evidence.
- [ ] #2 Any needed update has a bounded dependency/behavior proposal and supported environment coverage, not mechanical lockfile mirroring.
<!-- AC:END -->
