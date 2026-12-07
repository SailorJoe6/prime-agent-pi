---
id: PAPI-143
title: Bind typed machine inputs and emitted outputs
status: In Design
assignee: []
created_date: '2026-12-07T17:22:00Z'
labels: []
milestone: m-7
dependencies:
  - PAPI-142
  - PAPI-65
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.6
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/51f4ce239eb087b742ace5b17c0c7548550e8677/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/7d4058ba240d2c847a5e158a918e2f8027bf7531
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/9d35949739812c409c430b44dd9098d1833acf67
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: feature
ordinal: 143000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream boundary: v0.10.5 033eea1705c5ae953fe7cd7a5e7e7c45317e0dfe -> v0.10.6 51f4ce239eb087b742ace5b17c0c7548550e8677. Actual Pi assessment HEAD: e5c4410a5555fec75e1410d86511af48abe0cbdc.

Pi runtime/factory.py and PAPI-65 Python-state design cover earlier outputs but not directory emit contracts. Full compare required before selecting shared validator.

Provide await rlm.factory.emit and inputs for directory child; validate every value atomically with exact field error, copy top-level file beside session, reject nested file or Python-state file ports at load. Include daemon worker and --print --no-session children.

Follow docs/product-contract.md: preserve public v0.9.8 extensibility, Orca/Prime Claw, Python-first execution and existing user state; adapt behavior, not Rust internals. This is research/intake, not completion evidence. No tests or runtime probes ran in this pass.

Additional baseline corrections: optional/empty output contracts still expose inputs; stage file ports per emit call and publish only with atomic output commit (concurrent/failed emits preserve prior file bytes), resolve relative file against current kernel cwd after os.chdir; emit-only prompt guidance only when declared; canceled Python check cannot mark outputs done.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Valid inputs/params/outputs round-trip and invalid values keep nothing with exact error field.
- [ ] #2 File restrictions are enforced at load and copies survive normal/fileless print child execution.
<!-- AC:END -->
