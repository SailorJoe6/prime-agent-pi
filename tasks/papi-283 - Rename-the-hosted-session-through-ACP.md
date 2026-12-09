---
id: PAPI-283
title: Rename the hosted session through ACP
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/200aae8019da2e19162a3279817fe9b7853c5289
documentation:
  - doc-5
  - docs/product-contract.md
type: feature
ordinal: 283000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream v0.10.8. Provide _session/rename with nonempty title, hosted identity and close-state checks, delegating to actual daemon rename instead of just local metadata. Follow docs/product-contract.md; preserve public v0.9.8 extensibility, Python-first behavior, settings, credentials, sessions, Orca and Prime Claw. Intake only; no Pi defect reproduction or implementation is claimed.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/coding-agent/src/modes/acp/acp-mode.ts request registry has no _session/rename
- packages/coding-agent/src/modes/daemon/daemon-protocol.ts existing rename surface

Deduplication / scope boundary:
- PAPI-20 Done Python rename is not ACP rename
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 ACP request with valid hosted identity updates canonical session title and returns actual title; list/roster reads show it.
- [ ] #2 Blank title, foreign/unknown session and closing-session requests fail without mutating any session; use optional capability negotiation if Pi daemon wire extension is required.
<!-- AC:END -->
