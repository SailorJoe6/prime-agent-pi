---
id: PAPI-151
title: Isolate simultaneous share exports and wait for complete session metadata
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/49ac362d3c0e59a3b5a93a8975b43e053f5fdd8c
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/832ace90fdfbbdf3748e2d810750e174c0e0d376
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/5131d4d1d5b96a1810ea8ab2c56a6fc4a0026253
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 151000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream boundary: v0.10.5 033eea1705c5ae953fe7cd7a5e7e7c45317e0dfe -> v0.10.6 51f4ce239eb087b742ace5b17c0c7548550e8677. Actual Pi assessment HEAD: e5c4410a5555fec75e1410d86511af48abe0cbdc.

Pi share/export implementation and daemon session export handlers are leads; actual fixed temp path/lock behavior not fully read.

Compare concurrent /share isolation and /export,/share tools/system-prompt completeness under concurrent session requests.

Follow docs/product-contract.md: preserve public v0.9.8 extensibility, Orca/Prime Claw, Python-first execution and existing user state; adapt behavior, not Rust internals. This is research/intake, not completion evidence. No tests or runtime probes ran in this pass.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Two simultaneous shares cannot delete/upload each other files.
- [ ] #2 Concurrent session access never silently omits tools or system prompt in exports; temp resources clean up.
<!-- AC:END -->
