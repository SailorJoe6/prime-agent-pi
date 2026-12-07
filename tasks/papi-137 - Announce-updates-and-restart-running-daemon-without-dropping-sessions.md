---
id: PAPI-137
title: Announce updates and restart running daemon without dropping sessions
status: In Design
assignee: []
created_date: '2026-12-07T17:22:00Z'
labels: []
milestone: m-7
dependencies:
  - PAPI-52
  - PAPI-61
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.6
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/51f4ce239eb087b742ace5b17c0c7548550e8677/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/be11f2e809700764f587d8f153b3a71db1d91505
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/f0b1e1b9e0cb673ba73318312af8b46863937126
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 137000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream boundary: v0.10.5 033eea1705c5ae953fe7cd7a5e7e7c45317e0dfe -> v0.10.6 51f4ce239eb087b742ace5b17c0c7548550e8677. Actual Pi assessment HEAD: e5c4410a5555fec75e1410d86511af48abe0cbdc.

Full Pi cli/native-update.ts prepares verified installer; orchestration/restart path outside that module not fully compared. PAPI-61 packaging and PAPI-52 local archive do not prove .6 notice ordering.

Compare /update and CLI installer path: publish update notice before workers stop, restart (not shutdown) live daemon, restore attached sessions including telemetry-disabled ones, avoid fake elapsed durations. No unattended activation authorization.

Follow docs/product-contract.md: preserve public v0.9.8 extensibility, Orca/Prime Claw, Python-first execution and existing user state; adapt behavior, not Rust internals. This is research/intake, not completion evidence. No tests or runtime probes ran in this pass.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Both invoked update paths notify clients before stop and restore sessions on new daemon.
- [ ] #2 Telemetry-disabled sessions survive update restart without opt-in errors.
<!-- AC:END -->
