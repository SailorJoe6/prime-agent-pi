---
id: PAPI-76
title: Retain deleted-child spend in saved agents-view totals
status: Done
assignee: []
created_date: '2026-12-06T17:16:00Z'
updated_date: '2026-12-07T16:02:00Z'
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
- [x] #1 A valid synthetic saved child0.30 spend remains included in real saved agents-view rollup after durable delete/tombstone and reload, with regression proven red before the fix; deleted row remains hidden.
- [x] #2 Normal/live/saved totals do not double count child spend, including relevant reopen and nested deletion controls; no unsupported claim about title, /usage or underlying accounting is substituted.
- [x] #3 Modified focused persistence/view suites, deterministic shuffle repetitions where relevant and required checks pass with exact source/provenance and explicit fixture/E2E coverage limits recorded.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. In the isolated exact-release checkout at 33fe25948315baf8b238be48d6886f73fc078844, extend the existing saved-catalog/view tests with synthetic root-depth-0 sessions containing user entries and explicit usage. Drive real supervisor list_saved_sessions, saved reconciliation and actual AgentsViewMode rendering. Prove the parent displays $0.30 before durable appendDelete, then fails to retain it after a fresh ledger/catalog read while the child row stays hidden. Preserve the red output and surviving transcript/tombstone checks.
2. Correct the catalog-to-view accounting boundary, not transcript accounting. Proposed technique: derive deleted descendants’ own spend from existing ledger edges and retained transcripts, deduplicate canonical session paths, route each hidden contribution to the nearest visible ancestor, and carry a separate optional retained-cost value into the rollup. Add it once alongside authoritative live-or-saved own usage; do not count it as a child row or inflate descendant counts. Preserve durable ledger format and ordinary live/saved/reopened usage attribution. Keep this technique revisable if source/test evidence supports a smaller equivalent correction.
3. Classify any added daemon response metadata as additive/capability-gated; update schema revision and relevant compatibility declarations, preserve the existing command and protocol version when compatible, and test new-client/old-daemon degradation and old-client/new-daemon tolerance. No startup requirement or public v0.9.8 API/state break. Avoid SessionManager edits owned by PAPI-74.
4. Prove green through actual rendered saved totals after reload and reopened/live reconciliation, with no-child, ordinary nondeleted child, mixed siblings and multiple-generation deletion controls. Check hidden rows, tombstones, retained transcript bytes, zero double counting and unchanged nondeleted totals. Use existing suites, concrete fixture events and finally cleanup; isolate inherited depth/factory settings in launch environments only. This is durable appendDelete coverage, not full live UI/delete-command E2E.
5. Run every modified test file directly from coding-agent package root, repeat ordering/persistence suites with deterministic shuffle seeds stopping on first failure, run npm run check with full output and check:test-policy, and add a coding-agent changelog fragment. Record exact candidate/provenance, red/green evidence and coverage limits in PAPI-76. Commit/push only owned files; parent reviews, integrates and releases. Leave acceptance/Done to parent; no installation, activation, restart or release publication.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Root accepted AC1-3 retrospectively for candidate e88d2afa370dc714a1221b48e492be68f743fa8e integrated via 8119ff0ed07e0dda1fba42786f5857046f821a49, after reviewing the complete task, retained initial/review-revision reports, coordinator semantic acceptance at 2026-12-06T18:45:54.585Z, independent review CLEAR and published integration evidence. Actual rendered synthetic spend survives durable delete/tombstone and reload while deleted rows stay hidden. Live/saved/reopened deduplication, leaf-first and middle-first nested deletion and unique discovery-callback controls support the accepted source outcome. Historical focused suites, shuffle repetitions and required checks remain retained evidence and were not rerun by maintenance. Coverage is durable appendDelete, catalog/render and synthetic compatibility fixtures, not full live UI/delete-command or old-process E2E, permanent-unlink or universal-queue proof. No title, /usage or underlying-accounting loss claim is substituted. This closes the source task, not current 0.10.1 whole qualification, release publication or runtime activation.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Completed the reviewed saved agents-view deleted-child spend correction at e88d2afa370dc714a1221b48e492be68f743fa8e, integrated via 8119ff0ed07e0dda1fba42786f5857046f821a49. Root accepted all three ACs from retained real-render/tombstone, nested accounting, deduplication, compatibility and integration evidence. Recorded fixture/E2E limits remain; no tests rerun or whole-release qualification claimed.
<!-- SECTION:FINAL_SUMMARY:END -->
