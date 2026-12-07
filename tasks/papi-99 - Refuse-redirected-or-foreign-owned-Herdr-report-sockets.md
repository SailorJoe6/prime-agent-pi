---
id: PAPI-99
title: Refuse redirected or foreign-owned Herdr report sockets
status: In Design
assignee: []
created_date: '2026-12-07T17:14:00Z'
updated_date: '2026-12-07T17:15:00Z'
labels: []
milestone: m-0
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.0
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/ef33d2c15aed4a089f115f709a9fc5bdd2126ec6
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/extensions/builtin/herdr-agent-state.ts
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/763094e1b6a7c17450ee8399b06cda1853847ca5/crates/pa-daemon/src/herdr.rs
documentation:
  - doc-2
  - docs/product-contract.md
type: bug
ordinal: 99000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream v0.10.0 #3261 includes same-effective-user, nonsymlink Unix-socket validation and fail-closed ownership checks for lifecycle reports. At Pi e5c4410a, the full built-in herdr-agent-state.ts connects directly with node:net createConnection and does not inspect target type/owner or reject symlinks. This is a source-supported missing trust-boundary outcome, not an executed exploit. Preserve ordinary supported pane reporting, extension deferral and Windows named-pipe ACL behavior; do not mechanically copy Rust internals.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 On supported Unix hosts, disposable fixtures establish that a legitimate owned socket receives reports while symlink, non-socket, foreign-owned and unverified/missing targets receive none.
- [ ] #2 A target that becomes a valid owned socket can begin reporting at a later legitimate lifecycle boundary; failed or hung validation cannot stall the session or authorize an unchecked send.
- [ ] #3 Release/report ownership and existing plugin override behavior remain intact; deterministic boundary tests fail without the socket trust protection and use only disposable resources.
<!-- AC:END -->
