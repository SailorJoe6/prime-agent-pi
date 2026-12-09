---
id: PAPI-269
title: Document the supported Pi frontend and gateway integration boundary
status: In Design
assignee: []
created_date: '2026-12-09T17:13:00Z'
labels: []
milestone: m-9
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.8
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/821925f705ce9f20ac8a9d5a0ff1ec834d89d01c/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/5635f644f7df592f74531447de00674cdf256b40
documentation:
  - doc-5
  - docs/product-contract.md
type: task
ordinal: 269000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream v0.10.8. Adapt released local JSONL frontend contract documentation to actual Pi daemon capabilities. State intended authenticated remote BFF/gateway as design only, not a new server or requirement to copy Rust wire fields/version. Preserve Orca and public extension integrations. Follow docs/product-contract.md; preserve public v0.9.8 extensibility, Python-first behavior, settings, credentials, sessions, Orca and Prime Claw. Intake only; no Pi defect reproduction or implementation is claimed.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/coding-agent/src/modes/daemon/daemon-protocol.ts
- docs/product-contract.md:2 preserves daemon integration, not unbounded mixed-version matrix
- PAPI-60 is explicitly later native Orca Chat/Bots scope

Deduplication / scope boundary:
- PAPI-60 In Design later product capability must not be pulled into this documentation task
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Document actual Pi session/prompt/transcript/control command and event subsets with current schema/capability evidence; each example refers to Pi source, not unsupported Rust commands.
- [ ] #2 Explain replay/reconnect/rebinding and local transport versus future authenticated gateway boundary; optional features are gated and unknown fields degrade according to Pi protocol rules.
<!-- AC:END -->
