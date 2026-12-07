---
id: PAPI-74
title: Reject saved session IDs that escape the artifact root
status: Done
assignee: []
created_date: '2026-12-06T17:12:00Z'
updated_date: '2026-12-07T15:50:00Z'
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
- [x] #1 A disposable real-recorder regression proves ../outside and .. saved IDs escape without the fix and are rejected before any out-of-root artifact write with the fix.
- [x] #2 Valid saved-session IDs load and write artifacts at intended paths through supported sync/async/open/list routes; malformed IDs fail truthfully without silently rewriting identity or requiring a fresh state directory.
- [x] #3 Modified focused suites and required checks pass with preserved .9.8 session/state/integration behavior; exact failed-before/passing-after evidence and any protocol/format impacts are recorded.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. In the isolated Orca checkout based exactly on 33fe25948315baf8b238be48d6886f73fc078844, inspect saved-header parsing, synchronous/buffer/asynchronous (including streaming) loading, opening, listing, artifact-path construction and SemanticEdgeRecorder integration. Use disposable synthetic state only.
2. Add regression coverage in existing suites showing ../outside and .. reach actual out-of-root recorder writes before the fix. Add valid UUID and safe historical-ID controls through supported load/open/list routes. Preserve evidence of the failing-before run.
3. Apply the smallest shared validation at the saved-header/artifact trust boundaries. Reject malformed or escaping IDs with truthful failures before artifact writes; retain safe existing identities, transcripts and state paths without rewriting or migration. Do not introduce UUID-only validation or hypothetical symlink hardening.
4. Run modified focused tests, relevant shuffled repeats, npm run check and npm run check:test-policy. Record passing-after evidence, compatibility limits and whether any daemon wire shape changed. Add the coding-agent changelog fragment.
5. Commit and push only owned source/test/changelog paths on the worker branch. Record evidence in this task and leave final acceptance, Done, merge and release to the parent. Before source edits, coordinate publication of In Planning and then In Progress in the independent task store with the parent.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Root accepted AC1-3 retrospectively for integrated candidate 3948b6db260c8ca54045444b323fc5432891ed03 via 8119ff0ed07e0dda1fba42786f5857046f821a49 after reviewing the complete task, retained initial/review reports, coordinator semantic acceptance at 2026-12-06T18:45:54.585Z, independent review CLEAR and published integration evidence. The actual SemanticEdgeRecorder traversal red/green, valid UUID and safe historical-ID controls, transactional active-session identity, invalid ledger-row omission and real registry-seed/job-scan repairs support the accepted outcome. Retained final reports record 206 tests under each of seeds 74/3259 and required checks; maintenance did not rerun them. No wire or saved-format migration was introduced. Recorded platform/fixture limits remain; this closes the source task, not current 0.10.1 whole qualification, release publication or runtime activation.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Completed the reviewed saved-session artifact-ID trust-boundary correction at 3948b6db260c8ca54045444b323fc5432891ed03, integrated via 8119ff0ed07e0dda1fba42786f5857046f821a49. Root accepted all three ACs from retained real-recorder, valid-state, review-repair and integration evidence. No tests rerun, format migration or whole-release qualification claimed.
<!-- SECTION:FINAL_SUMMARY:END -->
