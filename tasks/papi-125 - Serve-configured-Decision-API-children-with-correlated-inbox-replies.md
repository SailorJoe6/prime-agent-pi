---
id: PAPI-125
title: Serve configured Decision API children with correlated inbox replies
status: In Design
assignee: []
created_date: '2026-12-07T17:22:00Z'
labels: []
milestone: m-7
dependencies:
  - PAPI-110
  - PAPI-111
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.6
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/51f4ce239eb087b742ace5b17c0c7548550e8677/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/0557b152bb1337cf662699d00a93520ae5d87edf
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: feature
ordinal: 125000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream boundary: v0.10.5 033eea1705c5ae953fe7cd7a5e7e7c45317e0dfe -> v0.10.6 51f4ce239eb087b742ace5b17c0c7548550e8677. Actual Pi assessment HEAD: e5c4410a5555fec75e1410d86511af48abe0cbdc.

Pi tree/source search has no decisionModel or decision API; full upstream decision_api.rs production portion read. Existing generic spawn/child APIs must remain intact.

Support rlm.spawn(kind="decision"), configured authenticated model with per-request fresh credentials, ordinary-chat and internal systemone transports, validated choice/confidence/probabilities, seq correlation/null, error replies, <=4 images, bounded timeout/cancellation and usage even for refused completed answers. Hide decision rows/counts from user roster but retain ledger/list/cost. No priority feature implied.

Follow docs/product-contract.md: preserve public v0.9.8 extensibility, Orca/Prime Claw, Python-first execution and existing user state; adapt behavior, not Rust internals. This is research/intake, not completion evidence. No tests or runtime probes ran in this pass.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Ready child accepts valid correlated requests and malformed requests return errors; invalid choices/probabilities never pass.
- [ ] #2 Replies reach parent inbox with correct busy/idle behavior and read-by-sender.
- [ ] #3 Decision children remain listable/accounted but invisible in normal roster; no leaked requests after cancel/timeout.
<!-- AC:END -->
