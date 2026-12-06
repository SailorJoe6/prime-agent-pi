---
id: PAPI-76
title: Retain deleted-child spend in saved agents-view totals
status: In Design
assignee: []
created_date: '2026-12-06T17:16:00Z'
labels: []
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/pull/3121
documentation:
  - docs/product-contract.md
priority: high
type: bug
ordinal: 76000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
## Outcome
Retain deleted-child spend in the saved agents-view total without resurrecting deleted child rows or falsely claiming unrelated title, /usage or underlying accounting loss.

## Released .0 reproduction
Upstream #3121 first ships in v0.10.0 at 47c6b90d8af2330a562411bd284c7a07a8896f75. In exact Pi source169f689b6e147b66cd84ddc911907d4c29b3ccf3 plus bounded repaird33d0444e5889310ce6119f0073adee593af265e, a saved child transcript records0.30 cost. Supervisor list_saved_sessions plus real saved agents-view reconcile/rollup gives0.30 before durable appendDelete and0 after. Fresh ledger reader preserves the user tombstone and excludes child. The retained child transcript survives; the UI total alone is proven wrong. Evidence /tmp/papi-group6-evidence-20261205/group6-report.md and deleted-spend-depth-fixed.log (valid explicit rootdepth0/user entry control). Initial fixture failures are retained and are not production evidence. The regression uses durable appendDelete, not a full live UI/delete-command E2E; existing real daemon deletion/transcript control passed separately.

## Scope and limits
Implement the smallest saved-view/rollup accounting correction for this observable loss. Preserve deliberate deleted-row hiding, durable tombstones, normal child/parent totals and no double counting across saved/live/reopened states. Do not reopen PAPI-2, invent a title or /usage bug, restore deleted resources, or broadly redesign usage storage/protocol. Read actual ledger/catalog/view aggregation source and current tests before choosing technique. Use existing suite with synthetic saved state and durable tombstone; prove the valid0.30-before/after regression red then green, include no-child, normal child, multiple generations/deleted children and reload/double-count controls proportional to change. No real sessions, provider calls or credentials; concrete fixture events, finally cleanup and no readiness sleeps/retry-to-green. Run modified focused tests directly and required checks, with repeated shuffle seeds for ordering/persistence changes. Preserve public .9.8 extensibility, Orca, Prime Claw, Python-first and state compatibility per docs/product-contract.md; classify any actual daemon response-shape change with its negotiated capability/version requirements. Direct implementation must stay in own isolated exact .0 release lineage checkout, no later-main sweep or shared-code edits. Parent owns independent review/integration/release; no install, activation, restart or publication.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A valid synthetic saved child0.30 spend remains included in real saved agents-view rollup after durable delete/tombstone and reload, with regression proven red before the fix; deleted row remains hidden.
- [ ] #2 Normal/live/saved totals do not double count child spend, including relevant reopen and nested deletion controls; no unsupported claim about title, /usage or underlying accounting is substituted.
- [ ] #3 Modified focused persistence/view suites, deterministic shuffle repetitions where relevant and required checks pass with exact source/provenance and explicit fixture/E2E coverage limits recorded.
<!-- AC:END -->
