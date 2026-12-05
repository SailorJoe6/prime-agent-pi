---
id: PAPI-67
title: Align Pi source and packaged release version metadata
status: In Design
assignee: []
created_date: '2026-12-05T16:53:00Z'
labels: []
dependencies: []
documentation:
  - docs/product-contract.md
  - docs/pi-release-engineering.md
type: bug
ordinal: 67000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
On Pi main `53fd7149dddbd6f0de3b0a661b73c4100d7c8bba`, the source CLI reports `0.9.8` and uses that value as its current version in `prime-agent update --check`. The coding-agent package manifest at that commit still declares `0.9.8`. The approved public Pi version for this rollout is `0.10.0.2`: upstream parity baseline `v0.10.0` plus two independent Pi fixes.

Align the product version metadata and its consumers so source and packaged Pi identify the same approved version, without using a raw four-component version in npm metadata. This is a release-versioning repair, not a parity change or authorization to merge, tag, publish, install on a live host, or restart.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The source launcher and an exact packaged candidate report public version `0.10.0.2` via `prime-agent --version`.
- [ ] #2 `prime-agent update --check` uses that same current public version on both paths; deterministic feed tests distinguish older, equal, and newer Pi revisions and do not install or restart.
- [ ] #3 npm workspace and staged package metadata remain valid and lockstep where required; staged `0.10.0.2` maps to `0.10.0+pi.2` under the documented encoding, without using npm SemVer ordering for public repair revisions.
<!-- AC:END -->
