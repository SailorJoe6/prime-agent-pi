---
id: PAPI-160
title: Refuse insecure update URLs and transport downgrades
status: In Design
assignee: []
created_date: '2026-12-07T17:23:00Z'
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/a4689cfa31c7164152d323f24eb5cc6181d4b9ab
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/9d8d01025a16b90b1cfa0e2cfc4b22229685e51f
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 160000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream boundary: v0.10.5 033eea1705c5ae953fe7cd7a5e7e7c45317e0dfe -> v0.10.6 51f4ce239eb087b742ace5b17c0c7548550e8677. Actual Pi assessment HEAD: e5c4410a5555fec75e1410d86511af48abe0cbdc.

Full Pi native-update.ts downloads installer with fetch; source fixed Pi metadata alone does not prove redirect policy. pi-release-discovery/manifests and install.sh need full URL/redirect comparison. PAPI-52 source is exact Pi release host, not full downgrade proof.

Require HTTPS for manifest/installer/archive except intentional loopback HTTP, block HTTPS->HTTP redirects in installer and updater, explain refused URLs and reject insecure --source before work. Preserve Pi-owned update/rollback route.

Follow docs/product-contract.md: preserve public v0.9.8 extensibility, Orca/Prime Claw, Python-first execution and existing user state; adapt behavior, not Rust internals. This is research/intake, not completion evidence. No tests or runtime probes ran in this pass.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Each download leg rejects insecure remote URLs and downgrade redirects before execution/install.
- [ ] #2 Loopback fixture exception and user-facing refusal work; no silent skip or upstream Rust fallback.
<!-- AC:END -->
