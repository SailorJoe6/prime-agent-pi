---
id: PAPI-74
title: Reject saved session IDs that escape the artifact root
status: In Design
assignee: []
created_date: '2026-12-06T17:12:00Z'
labels: []
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/pull/3259
documentation:
  - docs/product-contract.md
priority: high
type: bug
ordinal: 74000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
## Outcome
Reject unsafe saved-session header IDs before they can escape the session artifact root at a real artifact write boundary, while preserving valid saved-session loading and artifacts.

## Released .0 reproduction
Upstream #3259 (f074e195e2cc46df7a95b4fe9f89ef686cd51c4c) first ships in v0.10.0. Synthetic saved headers with id:../outside and id:.. are accepted by SessionManager.open, sync/async loaders and listing metadata at exact isolated33fe25948315baf8b238be48d6886f73fc078844; affected modules are byte-identical to .0 base169f689b. getSessionArtifactDir resolves outside session-artifacts and the real SemanticEdgeRecorder writes there. All reproduction state stayed within one owned disposable temp tree and was removed in finally. Evidence /tmp/pi-v0100-groups23-33fe2594/session-header-probe-output.txt. An absolute /abs/outside string was accepted but Node join kept it nested; do not misreport it as an absolute-root escape.

## Scope and limits
Fix the actual header/artifact trust boundary with the smallest justified ID/path validation; reject malformed/unsafe IDs with a truthful actionable load/write failure, without silently rewriting IDs or losing valid existing transcripts. Cover all supported loaders that can reach real artifact writers, and preserve canonical saved-session UUIDs, valid session state paths and public session behavior. Do not add unrelated session format migration or require fresh user state. Use existing suite, disposable synthetic transcripts and actual recorder: proven red escaping write without guard, green refusal before out-of-root write, and valid-path controls. No real saved sessions, user files, provider credentials or live APIs. Run modified focused files and required checks, following docs/product-contract.md and daemon wire classification if a wire shape actually changes. Direct implementation must stay in own isolated exact .0 lineage checkout; no newer-main sweep. Parent retains independent review, merge and release authority; no install/activation/restart/publication.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A disposable real-recorder regression proves ../outside and .. saved IDs escape without the fix and are rejected before any out-of-root artifact write with the fix.
- [ ] #2 Valid saved-session IDs load and write artifacts at intended paths through supported sync/async/open/list routes; malformed IDs fail truthfully without silently rewriting identity or requiring a fresh state directory.
- [ ] #3 Modified focused suites and required checks pass with preserved .9.8 session/state/integration behavior; exact failed-before/passing-after evidence and any protocol/format impacts are recorded.
<!-- AC:END -->
