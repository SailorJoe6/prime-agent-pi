---
id: PAPI-80
title: Qualify Prime Agent Pi 0.10.1 stable candidate from e426
status: In Progress
assignee: []
created_date: '2026-12-06T23:26:00Z'
updated_date: '2026-12-07T01:34:00Z'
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

Approved first-CI correction phase (2026-12-07), separate from the original version-only preparation:
1. Retain original reviewed source5da45cc21aa726eed8d2279cf4b9adeb80569ae8, release/pi-0.10.1, failed CI47717481600, frozen source tar and all eight original artifacts unchanged.
2. Prepare one isolated repair descendant on fix/papi-80-semantic-compaction from5da, excluding PAPI-79 and later main changes. Keep public/staged0.10.1, workspace0.9.8 and catalog39386892056a676feb7cff071807abb72cbb4e96.
3. Limit corrections to five diagnosed causes: PAPI-15 meaningful threshold fixture loads and observed token brackets; PAPI-19 marked semantic wrapper with effective serving context transformed before observation/hash/send; bundled local agent-message installation into the dedicated test venv; missing UI fixture method; PAPI-41 test-only concrete process-exit cleanup preserving the original cold public CLI route.
4. Preserve all first failures and exact provenance. Complete focused direct/seeded tests and negative controls with exact restoration; normal check/test-policy/hook and independent final-head review remain required.
5. Root reviews the final corrected source tuple before any new main/CI decision. No workflow/job rerun, new CI, publication or runtime action is authorized by the correction approval. Fresh exact-final-byte compatibility and Docker install/update/offline rollback remain required; reuse mechanics, not previous PASS receipts.

## One additional bounded PAPI-29/PAPI-31 compatibility correction (owner disposition A, 2026-12-07)
Keep the release correction source based on frozen 5da45cc21aa726eed8d2279cf4b9adeb80569ae8, excluding PAPI-79, PAPI-39, PAPI-70 and later main. This adds one finite compatibility repair to the five recorded correction clusters, not a new audit corpus.
1. First capture deterministic OLD behavior using the real saved-page helper and the same public Agents view, with delayed saved-page arrival and the original Back+Enter path. Use real pass-through application/render observations where needed; do not claim the unrecorded seed-17 frame sequence or manufacture readiness with a timer, poll or race-winning wait.
2. Restrict any production correction to proven provenance for a just-created, untouched, abandoned ordinary root. Preserve scoped New's empty row and exact Back selection, legitimate saved/live/selected/ancestor anchors, PAPI-31 paging bounds, query/selection and stale-page guards. No global empty-anchor removal, saved-file deletion, lineage change, broad roster redesign or weakened assertions. If evidence cannot distinguish the abandoned new root from legitimate anchors, report that limitation before choosing another behavior.
3. Prove focused regression and negative-control sensitivity; retain existing root creation, scoped-empty, normal-anchor, selection and query coverage. Run modified files directly and multiple shuffle seeds, normal check/test-policy and exact-candidate independent review. Preserve every failure and exact restoration.
4. Keep early process identity/native-exit ownership separate. Fixing navigation does not resolve late disappearing worker descriptors; missing evidence still fails and retains HOME. No absence-as-exit, guessed descendant enumeration, prewarm or exit interception.
No new authentic CI, main promotion, backport from later main, release/publication, installation, runtime activation or restart is authorized by this record.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
The first authentic run47717481600 on5da/catalog393 completed FAILURE: seven assertions in jobs146297109950(kernel),146297109962(coding1/3),146297110047(coding2/3); aggregate146300778827 failed by dependency. Full original logs and immutable source tar SHA2566d6ef82af630a9a0447a1b0ea65a47378898c6a993a412564f11a913aaff3f1d remain under /Users/jlanders/.prime/agent/session-artifacts/01a1a8ec-0e89-71b6-881f-3f64f527cca8/pi-0.10.1-readiness. All eight native builds succeeded. Their downloaded archive/executable SHA256s and encoded clean-source/public+staged0.10.1/catalog/platform identities passed verification in first-ci-5da-archive-byte-identity-verification.json. This is original-source byte evidence ONLY, explicitly not release eligibility or corrected-source qualification.

Four diagnosed clusters now have local focused proof; source patches remain uncommitted pending fifth-cluster fan-in:
- PAPI-15: two expected-positive fixtures were below effective thresholds. Test-only12K shared50/95 and16K100 loads assert actual faux usage brackets. Original failures reproduced; percentage-ignore and reserve-ceiling mutants each failed the intended case, followed by restored3/3GREEN. No production threshold change. Logs /tmp/p80-sem-aw5b70vs; compaction.ts restored SHA25636072347ba930e1fa3c9f9fd8ce2f382d94591fa8c3815e6d58c8c4337c4f06a.
- PAPI-19: actual integration regression from existing AC repair92bc661d7bdbf6d1b23f8d0cc04faf3c4cd27f55: unmarked outer serving-prompt closure hid semantic marker/raw unwrapping; side requests retained parent recorder and child wire IDs were overwritten. Child ancestry/ledger assertions already passed; do not misstate this as absent parent registration. Repair keeps marked/raw-unwrappable semantic boundary and transforms actual serving context before observation/hash/dispatch. Original four semantic+compaction assertions RED;165direct and each17/83shuffleGREEN; hash-only mutant failed intended retry-ID invalidation. Exact semantic-edges.ts restored SHA256bfedb61c6a01237e70b80ad3edf0b238dfd3717ea68a6e88d6fc84a7fdbac0de. Historical Done PAPI-19 evidence is preserved, not edited.
- Kernel provisioning: base-only dedicated test venv intentionally lacked src-layout agent_message under explicit interpreter. ACTUAL ModuleNotFoundError captured; identical raw import passed after only bundled LOCAL editable skill install. Then removing that install made the existing actual messaging assertion fail with same diagnostic; reinstall restored real import/send/queued receipt/emitted message/ACP display GREEN. Full existing file4/4 direct and17/83seededGREEN. Production explicit-user-interpreter immutability unchanged. Disposable Mac Python3.11 proof and all raw/setup/process failure logs are at /var/folders/4_/twy0wz3s1mq650wnqzn1b8rr0000gq/T/papi80-kernel-proof-y86kh_jd; not LinuxCI/3.14 evidence or a full test:kernel lane run.
- UI: bare rebind harness lacked real class method startFactoryActivity. Only one fixture vi.fn() added; original TypeError RED reproduced, repaired full file43/43direct and each17/83shuffleGREEN. Narrow production behavior mutant made unchanged heartbeat test fail with heartbeat unavailable; exact production restoration then1/1GREEN. Logs /Users/jlanders/.prime/agent/session-artifacts/01a1a8ec-0e89-71b6-881f-3f64f527cca8/papi80-ui-proof. No weakened display/order assertion or production optional-call guard.

PAPI-41 remains IN PROGRESS, not fixed/qualified: ENOTEMPTY is teardown failure, not failed provider/key-selection behavior. Socket absence/shutdown ACK precedes full process completion; exact authentic CI writer was not captured. Existing helpers poll. Root accepted the smallest bounded TEST-ONLY identity-bound OS exit-event observer, concretely armed before shutdown and awaited through native exit plus observer/direct CLI CLOSE; retain HOME if completion cannot be proved. Current plan is Linux pidfd for this Ubuntu-registered fixture, no skip/fallback or speculative general portability framework. Preserve original cold CLI route, success/rejection assertions and defect sensitivity; no prewarm, exit interception or production protocol/interface change. Real daemon regression runs only in disposable Linux container, not beside Joe's Mac instance. Held post-socket IPC cleanup proof must show deletion waits, without claiming it identifies the original writer. Helper/container proof and final independent review remain pending.

Root explicitly approved all five isolated corrections, not main/newCI/publication. PAPI-79 separately merged/Done at main7589a5d4/native201896b08, excluded from this5da-based candidate. Authorized Mac maintenance was performed by the separate sole restart coordinator; saved branch/patches and existing owner identities were revalidated after verified recovery, without repeating completed proofs. This task performed no service restart. OriginalDescription/AC and historical version-only evidence are retained; these appended finite corrections are the separately approved response to first-CI failure. All five stable checks and final exact-subject qualification remain required.

Stopped Linux validation and additional accepted finding: the original immutable first CI47717481600 at source5da and its logs/artifacts remain failed/non-releasable evidence. Same owned container dependency preparation retained attempt1 tar-filter failure and attempt2 offline cache miss. Existing managed CPython3.11.18 was used without bootstrap; 87 exact locked registry tarballs were cache-filled with SRI checks, network-none restored, and one fresh offline attempt3 succeeded. Manifests/root lock remained unchanged; real catalog393 sidecars came from the hash/identity-verified first5da LinuxARM64 archive, not a small fixture or .3 PASS receipt.
Original test-source tar SHA256588486abeae8e730642e07ef7b1138d6251d9ef228383d77d1fbe181e7a8f814 remains frozen historical TEST input, not a final candidate. Its fixture1625a283 was superseded only by accepted test-helper cancellation/error-reporting correction: after a valid cancel, wait on the actual pidfd even across a signal ESRCH race; EOF before cancel remains failure; retain primary and cleanup errors. Current fixture SHA256d405ea53bf679d1c30317e064033426a4f26e19dae0bc91eb99a8ffbbfbf67d2.
Corrected TSX-route controlled ordering test passed; removing the native-exit wait failed the intended pending-cleanup assertion without cancellation masking; exact bytes restored. Full modified27-case file passed. Required seed17 then failed26/27 at ORIGINAL PAPI29 Back+Enter assertion: new empty ordinary root01a24e0e-6076-747c-8fb5-a9fd3590123d reopened, not a prior scoped row. Teardown separately failed closed on a listed-then-removed worker descriptor and retained HOME. No seed83 or provider/key mutant ran; no unchanged-byte retry or hidden green claim.
Read-only audit withdrew the initial wait-only suggestion. Empty ordinary roots are already draft; live filtering hides them, but saved-page anchor preservation can reintroduce the returned empty root after eviction. Exact seed17 saved-page frame order was not retained, so that source-backed ordering hypothesis is not a captured trace. PAPI29's ordinary root creation is proven; its final compatibility assertion and PAPI31 intentional normal anchors must both remain supported. Owner disposition A authorizes only the additional bounded compatibility correction above under their accepted contracts, not a new user-preference claim. No implementation or final qualification is claimed by this planning note.
Evidence directory: /Users/jlanders/.prime/agent/session-artifacts/01a1a8ec-0e89-71b6-881f-3f64f527cca8/papi80-papi41-proof/ (all direct/control/mutation/seed17 logs, cancellation-correction-receipt.json, seed17-papi29-readonly-diagnosis.md, papi29-native-and-early-identity-options.md, same-view-public-seams-readonly.md). Retained HOME/proc/descriptor observations are late diagnostics, not retroactive native-exit proof. Explicit-stop deletion waits for native exit, but ordinary root session_closed can remove descriptors earlier; do not ignore ENOENT. Existing owner continues only the authorized bounded work; fresh final source/commit/review and later separately authorized qualification remain required.
<!-- SECTION:NOTES:END -->
