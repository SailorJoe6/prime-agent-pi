---
id: PAPI-145
title: Recover factory runs and retirement records across kernel restarts
status: In Design
assignee: []
created_date: '2026-12-07T17:23:00Z'
labels: []
milestone: m-7
dependencies:
  - PAPI-13
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.6
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/51f4ce239eb087b742ace5b17c0c7548550e8677/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/23dab0e5e2d8abefcad31c8caafeb0c3bfe9f192
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/388dcb5abf947bdcb5f286b0dc2cc3a0129090a0
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: feature
ordinal: 145000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream boundary: v0.10.5 033eea1705c5ae953fe7cd7a5e7e7c45317e0dfe -> v0.10.6 51f4ce239eb087b742ace5b17c0c7548550e8677. Actual Pi assessment HEAD: e5c4410a5555fec75e1410d86511af48abe0cbdc.

Pi runtime/factory.py + machine runtime registry are full-comparison leads. PAPI-13 Done runtime starts/recovery is not a ledger for new journal/boot-rearm/tombstones.

Persist run registry and in-flight admissions under session artifacts, auto-rearm at boot, daemon registry retains machine sessions; failed snapshot has durable loss marker (corrupt marker warns but does not block load), terminal runs enter bounded atomic retirement ledger with end/reason/state; interrupted/corrupt write retains prior records.

Follow docs/product-contract.md: preserve public v0.9.8 extensibility, Orca/Prime Claw, Python-first execution and existing user state; adapt behavior, not Rust internals. This is research/intake, not completion evidence. No tests or runtime probes ran in this pass.

Additional baseline corrections: persist resume consistently, retry failed writes, never snapshot inconsistent in-flight state, retain finished runs with live children; print host intentionally saves no rearmable runs and refuses resuming a prior-process run.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Kernel/daemon restart resumes collecting existing children without extra factory call or duplicates.
- [ ] #2 Status distinguishes retired from unknown/lost; snapshot failure is visible across restart.
- [ ] #3 Torn/corrupt registry/ledger faults preserve valid prior state and do not orphan ownership.
<!-- AC:END -->
