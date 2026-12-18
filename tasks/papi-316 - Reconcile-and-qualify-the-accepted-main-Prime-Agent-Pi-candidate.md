---
id: PAPI-316
title: Reconcile and qualify the accepted-main Prime Agent Pi candidate
status: In Progress
assignee: []
created_date: '2026-12-10T02:35:00Z'
updated_date: '2026-12-18T16:42:00Z'
labels: []
dependencies: []
references:
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/commit/47eb52aa3229c37cf2559e9c05d15662df478fe1
  - https://github.com/SailorJoe6/prime-agent-pi/releases/tag/pi-v0.10.2.5
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/commit/3d44c7d32d142efc39134cc469f132907be44cd4
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/commit/ef760567dda25fe4926447d8e0584ad26aa358ff
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/commit/e64c50608e3e5c51d23cfc40c5acab46071e4147
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/commit/9085945b6a14aacef8af138e8c1020f85a8abd75
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/commit/8c05c7f93ec2fbee207ab069ba97eff64b726ebb
  - https://github.com/SailorJoe6/prime-agent-pi/actions/runs/48230124250
  - https://github.com/SailorJoe6/prime-agent-pi/actions/runs/48400198733
documentation:
  - docs/product-contract.md
  - docs/pi-release-engineering.md
  - docs/pi-only-fixes.md
type: task
ordinal: 316000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Reconcile the existing private PAPI-316 candidate toward complete applicable released upstream 0.10.3 parity under docs/product-contract.md. Reuse the same Builder, existing candidate checkout and thirteen-path checkpoint from frozen 47eb52aa3229c37cf2559e9c05d15662df478fe1; preserve the recorded before hashes and evidence. Combine actual accepted main 976fe8c569a001ad87d6d524364a3345471fc927/P317 with only necessary semantic retention carries from 3d44c7d32d142efc39134cc469f132907be44cd4, ef760567dda25fe4926447d8e0584ad26aa358ff, e64c50608e3e5c51d23cfc40c5acab46071e4147, 9085945b6a14aacef8af138e8c1020f85a8abd75 and 8c05c7f93ec2fbee207ab069ba97eff64b726ebb. This is semantic reconciliation, not whole-file replacement, reset/rebase/recreation or mechanical merge of public-only commits.

Joe's explicit 0.10.3 direction and Root's recorded integration scope supersede the former standalone 0.10.2.6/unchanged-0.10.2 instructions. No replacement fourth component, Pi-only classification, achieved parity or release identity edit is authorized by this correction. The withdrawn private .6 label is historical/inert and unqualified. All applicable .3 outcomes must be completed and verified before claiming or publishing that milestone; the parity owner owns PAPI-195 verification and the remaining-outcome completion map. Do not duplicate that work or repeat settled upstream audits/reviews. Local authorship, retention carries and qualification alone do not justify a Pi revision.

Preserve all accepted main behavior, authorship/history, public v0.9.8 extensibility, Orca/Prime Claw integrations, Python-first defaults, existing user state and rollback. Preserve P65/P66 factory behavior, P84 usage, P193 final-answer/compaction and P23 cancellation/semantic unwrap. P317's actual schema45 row-correlation capability, field/command maps, serving-endpoint negotiation, local object identity, remote cursors and four regressions must coexist with the separate optional pending-state46 carry; protocol7/startup compatibility remains unchanged. Inspect actual target drift before any later schema choice.

Current admission is source edits plus focused offline synthetic Node tests/modified files and required source checks using existing dependencies/inputs. Additional source allowance128MiB and evidence/temp allowance512MiB require free-space preflight and honest allocation samples, not peak claims. No new actor, checkout, acquisition, network, foreign writable cache, undeclared Python/kernel/native-process environment, Docker, CI, bundle, qualification, publication or activation. Stop on the first unexpected failure and preserve its exact command/bytes/log; no unchanged retry, skipped/weakened assertion or inflated deadline. Report one exact bounded missing-input request if necessary, without treating paperwork as a reason to idle on admitted source work.

Later exact-source sealing, required checks, one separately admitted nonpublishing eight-target CI/new-bundle identity, bounded compatibility and serialized isolated Docker lifecycle remain necessary only once complete .3 parity is established. Public0.10.2.5 is immutable rollback/prior-source evidence, never proof of new bytes. Keep tags/assets/archives/rawlogs/receipts, unrelated resources, P230/P68Done, P80unresolved, P177/P178 boundaries and GLOBAL5/P27/PC76/PC79 holds unchanged. No sixth legacy capture or sealed-payload reread. Main merge/publication/local installation/restart retain their own authority. Native changes require a fresh short Root+Watcher exact-task window and supported CLI with literal task-only commit/nonforce publication; this draft holds no reservation.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 One reviewed clean candidate combines actual accepted .3 source, including P317976 and preserved twenty Done outcome receipts, with only necessary previously published retention carries. Exact before/checkpoint provenance, final SHA/tree/parents/ancestry/full diff and source/catalog/runtime/lock/manifest inputs are reviewed without overwriting accepted behavior or protected public evidence.
- [ ] #2 Only after ALL upstream fixes and feature additions required for0.10.3 parity are completed and verified, the public identity and valid existing package encoding identify that achieved upstream0.10.3 release under docs/product-contract.md. A fourth component counts ONLY specifically identified Pi-only fixes/features unrelated to ANY upstream work, never upstream parity or qualification. Workspace npm versions remain0.9.8 unless separately authorized; notes distinguish actual integrated behavior, retention and limits without relabeling the present incomplete checkpoint or altering published releases. Joe has already selected0.10.3 as the next parity release; no fresh target-choice approval is required.
- [ ] #3 Exact-candidate repository checks and test policy plus agreed affected source suites pass, including meaningful negative controls and deterministic ordering repeats where required. Actual candidate failures are diagnosed specifically; any new repair receives separate finite Root review. No waived/skipped/weakened checks, raised deadlines or retry-to-green evidence.
- [ ] #4 One admitted nonpublishing eight-target native CI run passes the agreed exact-source checks and produces artifacts bound to the reviewed source/catalog/version. Archive/executable/runtime/installer identities, checksums, manifest and notes agree on that exact new bundle; previous public qualification is not relabelled.
- [ ] #5 Agreed exact-new-package compatibility and serialized isolated ARM64 Docker install/update from public0.10.2.5, offline rollback/reinstall/repair, TTY restore, extension/tool continuity and persistent default Python checks pass with synthetic state preserved. Tested environments, unchanged prior-source reuse, original exit/resource-settlement proofs and untested support limits are explicit; exact owned resources are cleaned while immutable evidence and unrelated resources remain.
- [ ] #6 A five-check readiness report binds exact source/package evidence to complete applicable0.10.3 parity, actual failures, reuse, coverage and separate publication gates. P230/P68Done, P80unresolved, protected releases/evidence, P177/P178 boundaries and GLOBAL5/P27/PC76/PC79 holds remain unchanged; no unsupported parity claim, publication, activation/restart or unauthorized resource operation occurs.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
## Scope and current state
Follow docs/product-contract.md and the recorded P316-UPSTREAM-03-ROOT-INTEGRATION-ADMISSION.json. Same Builder and existing direct checkout only. The 20 Done m-3 accepted source tips are already ancestors of both47eb and actualmain976; retain their existing review/validation receipts and limits. Do not rerun a full upstream audit or duplicate parity-owner P195. Former .6/schema44/unchanged-.2 release assumptions are superseded, not historical receipts rewritten.

Current reviewed accepted-source selection additionally includes PAPI-319 canonical main `8553b16cb67df406e4989735e5b314bcdbf63b7e`, sole parent `e15a7759de4431b9125d8c78e56805e43d69b233`, tree `06bd8ae9c247c00ead7bd17b1246b6480177e855`. Root verified its twelve published blobs, publication and native Done receipt. The accepted P205 four-path carry and 31-path checkpoint remain the starting candidate. This extends source selection only; it does not authorize a blanket main merge, parity/release claim, identity edits or CI/runtime operations.

## 1. Preserve and combine actual source
Keep the exact thirteen-path before hashes, frozen47eb provenance, existing completed dependency preparation and source-check evidence. Semantically combine actual P317976 twelve-path delta with the private carries; no whole-file overwrite, rebase/reset or recreation. Preserve P317 schema45 capability/maps/serving-worker gating/local WeakMap/remote cursor handling/four tests; keep pending-next-turn46 separately negotiated, protocol7 and startup unchanged. Preserve factory-handoff-before-root-return, P65/66/P84/P193/P23 behavior and all public interfaces.

Review then carry only the accepted P319 twelve-path delta. The non-mutating apply check is clean. Eleven paths should match published blobs; `daemon-agent-connection.ts` must combine P319's constant import and deadline-clamped greeting wait with the already reviewed private untouched-draft method, yielding the separately reviewed combined hash. Preserve all other thirty checkpoint files byte-exact and the pre-existing private changes in the overlapping file. No rebase, whole-file transplant or merge of unrelated main changes. Stop on any real hunk, source or hash drift; propose an exact adaptation before editing.

## 2. Minimum carry controls
Adapt the serving-prompt hash/observed-sent/retry regression and pending-context/untouched-root controls to current suites/harness. Cover new-client/old-serving-endpoint and legacy-client/new-endpoint behavior, schema/capability absence, pending/unknown state, active work and identity drift. Do not mechanically copy obsolete native fixture topology. Keep final public P15 table12k/12k/14k separate from80k/20% continuation; reconcile only actual fixture requirements. Required process/runtime environment not in admission is an exact input boundary, not permission to provision it.

## 3. Current bounded validation
Use existing dependencies and offline synthetic Node tests from package roots. Run every modified test directly; prove meaningful production RED/restored GREEN and ordering shuffle seeds where applicable, stopping on first unexpected failure. Run npm run check with full output and standalone npm run check:test-policy. No sleeps, retry-to-green, broader test waivers or new production repair inferred from old CI. Record full command/output, exact hashes, free-space/allocation samples and limits within128MiB source/512MiB evidence-temp allowance. Preserve declared prior failures/skips honestly.

After a separately admitted finite source carry, validate all four P319-modified suites directly plus current agent-connection, reconnect-park and routed-client suites against the actual combined candidate. Run modified timer/process/ordering suites with shuffle seeds17 and83, full repository checks and standalone test policy, and inspect final formatting bytes. Keep actual counts and first failures. Do not reuse the owner's focused169 tests as combined-candidate proof. Any sensitivity mutation must be explicitly bounded and restored exactly; no duplicate legacy capture. Preserve the accepted four explicit-interpreter ACP passes as scoped evidence, never as managed-default or packaged Python qualification.

## 4. Return combined checkpoint
Return exact unsealed diff and hashes, P317 preservation, tests/source-check logs, remaining gaps and one finite next step or exact missing-input request. Do not edit version/counter fields, push, dispatch CI or claim parity/qualification. Prepare native Description/Plan/AC/Notes draft only until fresh Root+Watcher window; preserve all six unchecked ACs and unrelated metadata/foreign task bytes.

## 5. Eventual .3 qualification, only after applicable parity completes
Use parity-owner completion evidence for every remaining applicable outcome, including P27 hold resolution without legacy-capture replay. Explicitly correct package/ledger/notes framing under the standing contract; choose truthful identity/encoding only at the authorized identity phase, no assumed fourth component. Seal reviewed clean source/tree/parents/ancestry/full diff/catalog/runtime/lock/skill and manifest inputs before separately admitted feature push, CI or material resources. Resolve exact pins/available inputs/conservative peak estimate and acquisition gaps; sample actual allocation honestly, not a completion-as-peak claim.

Then bind one admitted nonpublishing eight-target CI run and new archive/executable/runtime/installer digests/checksums/manifest/notes to those bytes, not the release-writing workflow. Execute the agreed serialized isolated ARM64 Docker CLI install/update from immutable public0.10.2.5, offline rollback/reinstall/repair, TTY/session restore, extension/custom-tool continuity and persistent default Python checks with synthetic protected state and original exit/PID0/IO/no-OOM evidence. Reuse earlier qualification only as rollback/fixture design or justified unchanged-source evidence. No new platform fleet/live providers. Seal evidence and remove only settled attributable resources under the actual cleanup authority.

## 6. Final report and boundaries
Return the five-check readiness report for exact .3 source/package evidence, actual coverage/failures/reuse and remaining authority boundaries. Preserve immutable public releases, protected worktrees/state/history, unrelated tasks/resources and GLOBAL5/P27/PC76/PC79 holds. No new parity claim until complete applicable outcomes and exact-source evidence support it; merge, publication, installation/activation/restart remain separate authority.

The remaining parity map belongs to the existing parity owner and is incomplete, including applicable older milestones. The historical twenty-Done map is not a full current map; routing/intake documents and stale P205 navigation mapping are not behavior proof. Root's P319 CI triage found ten matched, unwaived baseline assertions and an Intel eight-minute preparation timeout whose internal stalled command remains unknown. Focused tests, publication and local package smoke do not qualify the release. Keep release blocked and preserve all existing holds.

## Finite amendment: three minimal current-candidate repairs

Preserve the accepted current42 carry and original six diagnostic REDs. Apply only ROOT-THREE-MINIMAL-REPAIR-ADMISSION.json: transport-neutral shell/inventory DTOs with daemon aliases and no wire change; explicit xAI fixture provider reselection with passive-subscription control and original caller identity checks; a connected-client getter spy confined to the four catalog view fixtures and restored in finally. Expected candidate44; preserve the other40 accepted paths, interpreter40, HEAD47eb, empty index and unsealed state.

Validate full boundary2 and xAI3, four exact catalog cases serially, then affected tests seeds17/83 with the exact catalog filter. Do not run the whole lazy suite or blocked UV/schema case. Inspect and bound any additional existing protocol/connection/P193 offline tests before running. Stop on first unexpected failure; no retries, timeout/assertion weakening or new skips. Finish full check, standalone test-policy, final byte/hash/44-path manifest and exact candidate patch for Root review.

Helper/interpreter seam and stale schema assertion remain read-only and separate. No provisioning/P41/default-managed Python qualification or native write/commit/push/seal/identity/runtime activation/release is authorized. Publish this amendment only under a fresh exact Root+Watcher reservation; no writer hold through validation.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Root accepted the read-only .3 readiness map: all20 Done source tips are already in main976 and frozen47eb. The exact thirteen-path before hashes/evidence are preserved. Joe/Root scope supersedes standalone.6 release instructions; no replacement identity or Pi-only classification is inferred. Current bounded slice combines actualP317 with necessary private retention carries and minimum offline synthetic Node controls using existing inputs only. P195 remains parity-owner-only. This content correction does not complete acceptance checks, seal source, establish qualification or claim release/parity. Current validation results and exact combined hashes must be appended from the final slice report, not presumed here. Root policy correction: the prior mixed .6 selection and explanation permitting upstream-related fixes under a Pi-only revision were wrong and are withdrawn. ALL required upstream fixes/features must be achieved before release; first three components identify achieved upstream parity; the fourth is ONLY Pi-specific work unrelated to ANY upstream work. Joe explicitly directs the existing software factory toward achieving then releasing0.10.3. Qualified routine integration, merge, nonforced publication and in-scope progress retain standing completion authority; agent-created phase labels must not create a new Joe approval gate. Genuine product/compatibility/foreign-ownership/runtime activation boundaries and exact checks remain. Root reviewed the full draft and approved these scope corrections; native status/AC completion are unchanged.

## Three-minimal-repair current44 source/Node checkpoint

All six original distinct diagnostic assertion REDs remain preserved. Root-admitted sections1–3 are complete: connection-owned transport-neutral shell/inventory DTOs with daemon aliases; explicit xAI fixture provider reselection plus passive-subscription preservation assertions; scoped connected-client getter spy in explicit/same-file catalog view fixtures, restored in finally. No production auth/catalog-routing repair or wire change was inferred.

Current candidate44: previous42 plus two modified test files; only two existing source DTO files changed, fragment unchanged; other40 accepted files and40 existing-interpreter code/metadata hashes fixed. HEAD47eb/treeeac4/indexempty/unsealed. Incremental logical source delta475B; resource endpoints are not peak claims.

Direct boundary2 + xAI3 + four exact catalog1each PASS. Seed17 and seed83 each boundary2+xAI3+catalog4 PASS. Additional offline protocol50+connection127+xai-auth4=181PASS; exact PAPI-193 semantic filter6PASS/39filter-unselected; explicit provider-reselection1PASS/59filter-unselected. Total215 test executions PASS across direct/repeated/related checks, not215 distinct tests. One REPL count expectation4 vs actual parameterized6 was corrected without rerunning the passing process. Full check EXIT0,939 files/no fixes, policy/types/installer/pushguard31/browser checks; standalone policy EXIT0. All44 bytes unchanged by check; no postformat rerun necessary.

Evidence: P316-THREE-MINIMAL-REPAIRS-OPERATION.json (ordered17 command results/full log hashes), final44 snapshots/manifest and full44 candidate patch with reverse-check PASS. Original six REDs establish the observed before/after evidence; removing fixture corrections is not claimed as a production sensitivity control.

Helper/interpreter seam and stale schema assertion remain read-only/not run. P41/default-managed/bootstrap/package/full-kernel/release qualification remain absent. Historical CI failures are not relabeled or waived. No native write/hold, commit/push/seal/identity/runtime activation/release occurred. This external Notes draft requires a fresh exact Root+Watcher publication reservation.

## Historical validation checkpoint — 2026-12-12

This entry records the accepted 57-path source and scoped validation checkpoint before publication of this entry. At that checkpoint PAPI-316 remained **In Progress**, with all six acceptance criteria unchecked (0/6 complete). Statements below describe that dated prepublication checkpoint, not later task-publication events. This record supplements existing Notes; it does not replace the Description, Plan, earlier Notes, metadata or historical failures.

The same unmerged candidate remains based on HEAD `47eb52aa3229c37cf2559e9c05d15662df478fe1`, tree `eac4d49130109fa9f9a8745270ad6066b1902deb`, with an empty index and 57 dirty paths. The finite eight-commit published-late inventory is source-carried, including P188 and the exact P203/P202 composition. Shared `interactive-mode.ts` is `9e0bde46cb784ce92a2bf615a0c143ad75b125a478a0377fae8beff0c1807ac1`; the five private addition hunks and other 49 accepted paths were preserved. This finite inventory is not complete applicable older/0.10.3 parity evidence; that map remains with the existing parity owner.

Accepted evidence, referenced rather than reproduced:

- `P316-P41-P188-EXACT-THREE-PATH-CARRY-50-PATH-VALIDATION-COMPLETE.json`, SHA256 `da285b561d699074409a538b4870754e62633816683b0935f8e4a126c3a28d9c`: P188 exact three-path carry, 192 auth test executions/64 distinct tests, direct and actual seeds17/83, standalone policy and final check. Prior scoped evidence, not rerun later.
- `P316-P41-P188-P203-P202-57-PATH-REMAINING-CHECKS-COMPLETE.json`, SHA256 `a7e40d03df889f171b7e2da054346a37e8f6ca79d63d5a5d0fb7355cd462bac6`: exact eight-path carry; coding39 executions/13 distinct tests across direct/actual17/83; native Node TUI38 passes/5 suites; standalone policy8710 and LAST canonical check9047 exit0. Full check:939 files/no fixes, policy against47eb, types, installer, push guard31 and browser smoke passed. Root independently accepted this bounded result.
- `P316-P41-P188-P203-P202-CURRENT-PRIVATE-NAVIGATION-OBSERVATION-COMPLETE.json`, SHA256 `be6d9cf5d5075b097293956161f09809ffc4e31123cd169d3a640afe6ffa0cbe`: one current-composition virtual ordinary-root Back observation16007 exit0, actual17 selected cases passed;53 filter-unselected of70, not70 passes or authored skips. Native cancellation count was not separately printed. Reused the earlier private-delta/RED evidence; no new sensitivity mutation, seeds or following policy/check. Root accepted this observation, not a new release requirement.
- Prior P41 focused lineage/identity/lifetime and sensitivity evidence remains unchanged and bounded. It is not whole26-case/default-bootstrap/universal worker-birth proof. `P316-EXPLICIT-SHELL-CATALOG39-45-PATH-SOURCE-NODE-COMPLETE.json` SHA256 `794db7b32b42d6f602e07a55d7d8acbe0a6efacb14400d442bed22c13e4e38a7` already resolves the explicit helper/catalog39 source seam in its recorded scope; the omitted locked-UV branch was not exercised.

All prior failures remain immutable: the wrong-runner Vitest TUI zero-discovery43129 is not a pass; Root corrected to native Node. Capacity stops and the post-unlink directory-size and primary-OID/LF orchestration assertions remain recorded with their exact Root dispositions. They were not product failures, waived checks or unchanged test retries. Clean private env-i/pinnedNode/offline/networkdeny/Root-kernel-write-deny inputs were used; no ignore_scripts, hook/base/config/validator bypass or live-provider/paid-token acquisition occurred. Historical commands with earlier flags retain their actual argv and limits.

Resource disposition and retention: exact completed outputs were removed only under new one-inode grants. Browser inode336305790 and old compile inode336077075 grants are consumed and cannot be replayed. The navigation run regenerated compile output `8a0e3aba`, inode336308906, SHA256 `fc912db445b0a42f807bd487928e64fd743eca89241581fd76c7c9bffc45ed3e`, and another compile output, plus five existing compile-entry updates; all were retained and are not protected-input changes. All old failure cases, logs, proofs, inputs, parents and other resources remain. Last observed inclusive endpoint including navigation receipt was50,044,152B; plus unchanged17,301,504B reserve=67,345,656B, above67,108,864B cap by236,792B before later records. No further runtime or cleanup follows from that arithmetic; endpoints are not peaks or exclusive/net reclaim claims.

Remaining outcomes: complete applicable older/0.10.3 parity, truthful identity and exact-source sealing, separately admitted exact-source nonpublishing eight-target CI/new artifacts, default locked-UV/full managed-kernel evidence and exact-new-package compatibility/lifecycle remain open in their actual scopes. Existing installed Root dependencies differ from the runtime lock; the explicit source fixture/ACP proof is not managed-default or packaged-runtime proof. Keep row45, pending46, catalog39 and protocol7/startup minima distinct. No version/counter, parity/release, native Done/AC, publication or activation claim is made. P192 remains independent with all three roots retained; GLOBAL5/P27/PC76/PC79/P177/P178 and other existing boundaries remain unchanged.

Cleanup status: the candidate is unmerged/unsealed with57 dirty paths. Retain its branch/worktree and failure evidence; no Episode was allocated in these slices. Joe's cleanup reminder applies after verified exact owned terminal merge, not as permission to abandon unmerged work or delete foreign resources. No merge, source commit/push, CI dispatch, activation or release occurred during these validation slices.

2026-12-18 bounded P316 integration/artifact-input phase: Root technically accepted published non-main source 18edf13f760999f51c1f81d96d437544cdeb858c, tree b76cc6591bab446427c8e0c5399101d23b0129c7, ordered parents 866a2d1652f03d8e964fa3a254701dac76751ff6 and exact1640a3ac4ca2897487fb3693c70c885ba0dc4b41 on papi-0.10.3-integration-2ef-d561. Prior12 component blobs unchanged; package-self-update-daemon test equals incoming1640 plus ONLY the reviewed mkdtempSync import/short unique temp-directory fixture correction. Original macOS107-byte socket bind RED retained (42PASS1FAIL); repaired full-file DIRECT/seed1921/seed1922 each43PASS; fullcheck939 nofix, standalone policy/diff and normal hooks passed. Root independently inspected tuple/all13 paths/blobs/delta/raw logs/hashes. Prior4257=15 remains866a unchanged-byte evidence; old2efCI is not18edf qualification. Report: INTEGRATION-18edf13-LOCAL-CANDIDATE.json in Builder next-release-readiness evidence. Root authorized ONE existing artifact-only CI invocation with public_version=0.10.3.5 and catalog_sha=39386892056a676feb7cff071807abb72cbb4e96, no preview_sequence, to produce immutable compiled P192 trial inputs and exercise versioned plumbing. Dispatch admission/result remains separately bound, not presumed passed here. Prospective versioned artifacts are NOT a published release or final0.10.3 parity qualification; source excludes unfinished Manager206 Windows delta, and194/199/206 remain explicit. P316 stays In Progress0/6 with original criteria/history/foreign fields preserved. No mainmerge/release/tag/userinstall/activation/P192faulttrial is authorized by this note; retired cumulative accounting/old agent phase holds do not create new gates.
<!-- SECTION:NOTES:END -->
