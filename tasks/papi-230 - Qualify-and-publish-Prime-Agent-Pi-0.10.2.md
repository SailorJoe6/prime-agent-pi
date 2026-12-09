---
id: PAPI-230
title: Qualify and release Prime Agent Pi 0.10.2
status: In Progress
assignee: []
created_date: '2026-12-09T04:06:00Z'
updated_date: '2026-12-09T04:06:00Z'
labels: []
dependencies: []
references:
  - https://github.com/SailorJoe6/prime-agent-pi/releases/tag/pi-v0.10.1
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/commit/05dde4284efe809ce6f90f1853debd0cc13d67d2
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/ea9d9602ec0938d9e454e8963107cd85af1565c6
documentation:
  - docs/product-contract.md
  - docs/pi-release-engineering.md
type: task
ordinal: 230000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Qualify and publish Prime Agent Pi stable 0.10.2 under Joe’s explicit drive-to-completion direction, after verified publication of 0.10.1 (GitHub release 474661104, source e64c50608e3e5c51d23cfc40c5acab46071e4147). Follow docs/product-contract.md; this is finite release work, not a new parity audit or an ongoing-policy epic.

Accepted bounded 0.10.2 parity source: 05dde4284efe809ce6f90f1853debd0cc13d67d2 (tree 19894bab3501e923ef13f4c9c2957b5242d199fe). Released upstream target: ea9d9602ec0938d9e454e8963107cd85af1565c6. Source handoff includes PAPI-23, PAPI-39, PAPI-45, PAPI-47, PAPI-54, PAPI-55, PAPI-58, PAPI-64 and separately tracked preceding PAPI-70. Their accepted native task evidence remains source evidence, not qualification of new release bytes.

Prepare a release branch from that accepted source and preserve the published 0.10.1 repairs. Keep later main work, including 0.10.3 features, out of this release; do not wait for 0.10.3 parity. Bind the actual merged/bumped release commit, public/package 0.10.2 identity, eight native artifacts and pinned catalog honestly. Existing workspace npm versions remain 0.9.8. Reuse unchanged evidence where valid and run the minimum real combined-path checks, exact-source automated/native builds and packaged install/update/rollback/compatibility checks needed for the five agreed stable checks. Preserve failed attempts and stated environment limits rather than weakening assertions or inventing named-receipt gates.

Publish immutable pi-v0.10.2 using the operator-authorized manual Pi GitHub Releases route when qualified. Verify exact tag/source, all published bytes/digests and actual stable discovery. Preserve older releases as rollback targets. No force/history rewrite, later-main contamination, provider switch, live provider tokens, ordinary HOME activation/restart, foreign cleanup, or changes to unrelated task holds. Reuse the same Builder and existing worktree; Root independently oversees evidence and routine findings.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The release source contains accepted 0.10.2 parity and published 0.10.1 repairs, excludes later-main features, and records exact released-upstream/source/catalog provenance.
- [ ] #2 All five agreed bounded stable checks pass for the actual candidate and its eight native packages, with unchanged-evidence mappings, failures and coverage limits preserved.
- [ ] #3 Immutable pi-v0.10.2 is published with exact qualified archives, installer, manifest, checksums and truthful notes; public tag/source/digests/stable discovery are verified without local activation.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Bind the accepted parity handoff, published 0.10.1 baseline and fresh native task/release inventory. Prepare the smallest combined release branch; resolve the serving-model semantic-wrapper overlap without dropping accepted cancellation/factory behavior.
2. Set source/public/package identity to 0.10.2 while retaining workspace 0.9.8. Run combined affected tests and required policy/check commands, obtain independent review, commit with ordinary hooks and push without force.
3. Run one exact-source CI with all eight native targets and a pinned catalog. Verify receipts, archives, executables, installer, manifest and checksums. Exercise packaged upgrade from published 0.10.1, rollback and relevant integration behaviors in isolated owned fixtures; reuse prior unchanged evidence with explicit bindings and limits.
4. Assemble truthful public notes and qualification evidence, resolve actual failures without ceremony, and publish the exact qualified immutable release. Verify public inventory, asset identities and stable discovery without local activation; record completion and hand back to Root.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
0.10.1 is published and publicly verified: release 474661104, pi-v0.10.1, exact e64c50608e3e5c51d23cfc40c5acab46071e4147, CI 48206001265, catalog 39386892056a676feb7cff071807abb72cbb4e96. All eleven asset digests match actual qualified bytes; public stable/exact-tag discovery succeeds. No main changes or runtime activation. 0.10.2 preparation is admitted under the same Builder. Virtual merge of accepted 05dde4284 and published e64c50608 shares base 5da45cc21 and has one agent-session constructor conflict: preserve P80’s context transformation inside the semantic wrapper instead of the obsolete outer adapter, while retaining accepted child cancellation and factory behavior. This is a proposed resolution, not yet a source commit or qualification.
<!-- SECTION:NOTES:END -->
