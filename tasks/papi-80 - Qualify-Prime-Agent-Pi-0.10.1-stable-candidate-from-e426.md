---
id: PAPI-80
title: Qualify Prime Agent Pi 0.10.1 stable candidate from e426
status: In Progress
assignee: []
created_date: '2026-12-06T23:26:00Z'
labels:
  - pkg:coding-agent
  - pkg:ai
dependencies: []
references:
  - docs/product-contract.md
  - docs/pi-release-engineering.md
  - >-
    /Users/jlanders/.prime/agent/session-artifacts/01a1a8ec-0e89-71b6-881f-3f64f527cca8/pi-0.10.1-readiness/initial-readiness-handoff.json
priority: high
type: task
ordinal: 80000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
## Outcome
Qualify one stable Prime Agent Pi 0.10.1 candidate and report eligible or blocked against the standing five checks in docs/product-contract.md. This readiness task does not authorize release publication or runtime activation.

## Exact source and identity
Immutable parity input: e426e1619def66a6fa8911630d4ddeab2f338e2d. Upstream target: 8aac8692456c00c01d4e53e60e6d3347a3506559. Source handoff: 14/14 m-1 Done at native b0a76cb22bbf9e57f36b16ff3c451aae5be19498; named dispositions 0581fa7c9a7200220b27ae9f02e7a976d5001d2c; accepted inherited .0 corrections and reviewed PAPI-78. Slack evidence is offline only, not live OAuth/workspace approval. No new parity audit.

The parity input still declares piRelease.publicVersion 0.10.0.3. Prepare a separately reviewed VERSION-ONLY descendant changing it to public/internal 0.10.1; keep workspace npm version 0.9.8. Stable tag is pi-v0.10.1; pin catalog 39386892056a676feb7cff071807abb72cbb4e96. The candidate commit must include the standalone Legacy-Publication: skip line. Do not merely relabel unchanged e426 staged bytes. PAPI-79 source-launcher work is separate and excluded; its main merge waits for this bump promotion or a newly reviewed tuple.

## Authorized finite work
Create an isolated version-only candidate from exact e426, run normal checks and independent exact-candidate review. One authentic nonpublishing CI run may produce the exact candidate matrix in parallel where appropriate; validate head/source/catalog/version/platform identities and all eight pi-native artifacts from the same run. Freeze installer from exact install.sh bytes, manifest, SHA256SUMS and truthful release notes including the exact upstream parity line. Qualify fresh compatibility and Docker lifecycle against those final bytes, including stable 0.10.0.3 -> 0.10.1 update and offline rollback. Bind the accepted source parity handoff to the final bundle without reopening the corpus.

## Authority boundaries
Root reviews the exact bump/main fast-forward tuple before canonical promotion. Publication requires separate exact approval after all five checks. No publication, installation, host activation, shared primary source/dist/dependency writes, DGX action, source alias repoint, restart, PAPI-79 backport, later feature work or legacy release workflow is authorized here. Preserve public release 471525771/pi-v0.10.0.3 and its immutable assets. Existing operator-reported Spark and macOS 0.10.0.3 metadata startup successes are bounded prior-version evidence, not qualification of 0.10.1. No live provider calls/credentials; use isolated deterministic fixtures and retain failed attempts.

Readiness record: /Users/jlanders/.prime/agent/session-artifacts/01a1a8ec-0e89-71b6-881f-3f64f527cca8/pi-0.10.1-readiness/initial-readiness-handoff.json
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The reviewed version-only candidate descends from exact e426, declares public/internal 0.10.1 with workspace 0.9.8 unchanged, includes the legacy publication skip footer, and excludes PAPI-79.
- [ ] #2 One authentic exact-source CI matrix and all eight native archives, embedded identities, source installer, manifest, checksums and truthful parity notes bind to the same final source and catalog.
- [ ] #3 Fresh compatibility and Docker install/update/offline-rollback receipts cover the final bytes, with known offline and platform limits explicit; all five stable checks are reported eligible or blocked without claiming publication or activation.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Prepare and independently review the version-only descendant; run one exact nonpublishing CI matrix; freeze and verify all distribution bytes; perform fresh bounded compatibility and Docker lifecycle; report five-check eligibility or blockers. Keep main promotion and publication as separate decisions.
<!-- SECTION:PLAN:END -->
