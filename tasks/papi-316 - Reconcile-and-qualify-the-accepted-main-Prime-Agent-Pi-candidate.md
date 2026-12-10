---
id: PAPI-316
title: Reconcile and qualify the accepted-main Prime Agent Pi candidate
status: In Progress
assignee: []
created_date: '2026-12-10T02:35:00Z'
updated_date: '2026-12-10T04:02:00Z'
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
Prepare and qualify one nonpublishing Prime Agent Pi candidate from frozen product main 47eb52aa3229c37cf2559e9c05d15662df478fe1 plus only the necessary reviewed carry-forward of public-release-only commits 3d44c7d32d142efc39134cc469f132907be44cd4, ef760567dda25fe4926447d8e0584ad26aa358ff, e64c50608e3e5c51d23cfc40c5acab46071e4147, 9085945b6a14aacef8af138e8c1020f85a8abd75 and 8c05c7f93ec2fbee207ab069ba97eff64b726ebb. The exact recipe is a semantic reconciliation, not blind cherry-picking merge commits or overwriting whole files. Preserve every already accepted main behavior, existing authorship/history and public v0.9.8 extensibility, integrations, Python-first defaults and user-state/rollback contracts.

Root selected proposed candidate public0.10.2.6, internal package0.10.2+pi.6, retaining the upstream0.10.2 claim. Preserve prior Pi repair counter5 provenance; do not reset or retrospectively recount historical fixes. This selected candidate revision is not an upstream0.10.3/0.10.8 parity claim. Keep workspace npm versions0.9.8; stage the valid candidate package encoding through existing machinery. Preparing source identity is not approval to merge a stable bump, publish, install, activate or restart anything.

Map every carried change to previously qualified public0.10.2.5 behavior/provenance: semantic-context transformation and request ownership, native process-suite isolation, deterministic keepalive/compaction fixtures, shared-kernel agent-message prerequisite, and version/changelog/provenance records. Inspect complete affected files and actual API types before changing them. Preserve accepted main capabilities and negotiated daemon wire behavior; resolve no conflict by assumption. Public source8c05, tag/assets, protected checkout, original qualified archives/source inputs/rawlogs and immutable publication/Root receipts stay unchanged.

Current main contains the accepted post-public source work, including PAPI-88/82/81/315 repairs and earlier integrated tasks; PAPI-87/97/175/176 verification outcomes do not imply extra feature changes or package qualification. PAPI-177 partial/open is neither a task dependency nor permission for its repair. No new intake, Rust main merge, whole-upstream parity sweep, old PAPI-80 capture/qualification continuation, P230/P68 reopening or compatibility break. The superseded private8c05+P82/P81 alternative must not consume CI or Docker resources.

Diagnose actual candidate-specific failures and propose any new repair separately for finite Root review. Observed main CI48400198733 includes compaction, native cleanup, xAI identity, P26 shell-catalog, connection import-boundary and shared-kernel failures; do not assume all survive the carry-forward or grant blanket production repair. Intel Python wheel preparation timed out at eight minutes after a missing-libLLVM rust-objcopy warning; causation is unproven. Do not skip checks, weaken assertions/deadlines or retry unchanged failures to green.

Use docs/product-contract.md and existing release machinery. After this canonical task is authored, planned, published and readiness-reviewed, use the same Builder directly in one isolated candidate checkout, not an Episode or new worker. Return the exact private candidate SHA/tree/diff/ancestry/version/catalog/manifest inputs for Root review before CI or material qualification resources. A remote candidate push, CI dispatch, base-image/dependency acquisition, containers and any new repair require their exact current admission; accepted topology alone is not launch authority.

Agreed qualification is complete exact-source repository checks/test policy and targeted affected suites, one nonpublishing eight-target native CI run, verified new-bundle archive/executable/runtime/installer digests and manifest/checksums/notes, bounded extensibility/integration compatibility, and serialized isolated Docker CLI install/update from public0.10.2.5, offline rollback/reinstall/repair, TTY restore, extension/tool continuity and real persistent default Python. Reuse old evidence only as fixture design, immutable rollback baseline or justified unchanged prior-source evidence, never new-byte proof. Record exact tested environments and support limits; no new platform fleet or live provider/account/user-transcript validation.

Resolve exact source/catalog/image/wheel/runtime pins, measured retained-input sizes, available inputs and a conservative peak-allocation estimate before CI/container launch; record actual peak allocations during the admitted run and separately review missing acquisition. At most one owned container runs at a time, with private HOME/TMP/synthetic state, read-only immutable inputs and network restricted to approved fixtures/preparation. Preserve original exit/outsidewait/PID0/IO-settlement evidence and remove only exact settled owned resources after evidence sealing. No unavailable old local-image assumption, unrelated brain/ralph/foreign-parent resources, Docker restart, prune or force. GLOBAL5 legacy capture cap and P27/PC76/PC79 holds remain unchanged; no sixth legacy capture, entry/export or sealed-payload reread.

Use fresh short Root+livingWatcher exclusive task-writer coordination for native changes and release it before tests/builds/review. Preserve protected main/release/cwd/store/caches/caller/foreign-parent/evidence. Deliver a source-bound five-check readiness report with honest reuse, failures and coverage limits. Code/main merge, push, stable publication, local install/activation/restart and unknown production repair remain separate genuine gates, not reasons to idle on routine scoped readiness.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 One clean reviewed private candidate preserves frozen47eb52aa accepted main behaviors and records only necessary semantic carry-forward from the five public-release-only commits. Complete affected files/API types, each carried behavior/provenance, actual final SHA/tree/parents/ancestry/full diff, dependency/public-interface impact and source/catalog/version/manifest inputs are reviewed; protected public8c05/main/history remain unchanged.
- [ ] #2 Candidate identity is public0.10.2.6/package0.10.2+pi.6 with unchanged upstream0.10.2 claim, carried revision5 provenance and valid existing encoding; workspace npm versions remain0.9.8. Changelog and release notes describe the actual integrated scope/carry-forward and limits without claiming a new upstream milestone or authorizing a stable bump merge.
- [ ] #3 Exact-candidate repository checks and test policy plus agreed affected source suites pass, including meaningful negative controls and deterministic ordering repeats where required. Actual candidate failures are diagnosed specifically; any new repair receives separate finite Root review. No waived/skipped/weakened checks, raised deadlines or retry-to-green evidence.
- [ ] #4 One admitted nonpublishing eight-target native CI run passes the agreed exact-source checks and produces artifacts bound to the reviewed source/catalog/version. Archive/executable/runtime/installer identities, checksums, manifest and notes agree on that exact new bundle; previous public qualification is not relabelled.
- [ ] #5 Agreed exact-new-package compatibility and serialized isolated ARM64 Docker install/update from public0.10.2.5, offline rollback/reinstall/repair, TTY restore, extension/tool continuity and persistent default Python checks pass with synthetic state preserved. Tested environments, unchanged prior-source reuse, original exit/resource-settlement proofs and untested support limits are explicit; exact owned resources are cleaned while immutable evidence and unrelated resources remain.
- [ ] #6 A five-check readiness report states exact source/package evidence, remaining failures and separate publication gates. P230/P68Done, P80unresolved, protected release/tag/assets/evidence, P177 status and GLOBAL5/P27/PC76/PC79 holds remain unchanged; no publication, activation, restart, new feature/upstream-parity claim or unauthorized resource operation occurs.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
## Scope and placement
Reconcile frozen main `47eb52aa3229c37cf2559e9c05d15662df478fe1` with only necessary semantic carry-forward from the five public-release-only commits named in the Description. Preserve all accepted main behavior, public v0.9.8 extensibility, integrations, Python-first defaults, user state and rollback. Use the same Builder directly in one isolated candidate checkout after plan publication and readiness review; no Episode or new worker. Follow `docs/product-contract.md`. The steps below are proposed implementation techniques, not additional acceptance criteria.

## 1. Bind the task and candidate inputs
Reread this exact native task and current selected-provider facts before each native update. Coordinate short, fresh Root+livingWatcher exclusive writer windows; preserve compatible task-store descendants, unrelated fields/bytes/indexes and source work. Publish only this task through supported Backlog CLI operations and literal-path-only Git commits; release the writer before source work, tests or review. Do not reuse the consumed CREATE grant.
After planned/published readiness review and exact implementation admission, allocate the one isolated direct checkout from frozen `47eb52aa`. Preserve the existing main, public `8c05` checkout/history/tag/assets and original evidence. Record source ancestry, lockfiles, actual tooling and selected catalog before changing code. Do not derive the superseded private `8c05+P82/P81` candidate or incorporate unrelated later main changes.

## 2. Reconcile the five release carries semantically
Compare full affected files and actual API types between frozen main, each original carry and the qualified public release; classify each behavior as already retained, necessary carry or superseded implementation. Keep original authorship and explicit provenance. Do not mechanically cherry-pick merge `9085945` or overwrite whole files.
- Preserve serving-model transformation inside `wrapStreamFnWithSemanticEdges`, request ownership and side-question/child separation while retaining newer main budget, wrapper and context behavior.
- Reconcile pending-next-turn context, untouched-empty-root navigation, session actions, cron/heartbeat and daemon/client behavior across session manager, connection, supervisor, agents view and interactive mode. Main is protocol 7/schema 44; public source is protocol 7/schema 37. Preserve newer main capabilities. Classify the resulting wire delta, allocate any needed schema revision without collision, maintain compatibility maps, and cover new-client/old-daemon plus old-client/new-daemon behavior. Do not copy schema 37 over main or make optional metadata a startup dependency.
- Carry only necessary native process-suite isolation, actual completion/keepalive and compaction fixture corrections, and shared-kernel `agent_message` prerequisites. Reconcile the native harness and CI placement with accepted main rather than restoring an obsolete test topology. Keep actual threshold/budget assertions and event-based readiness; no sleeps, retries, raised deadlines or skipped checks. For the two P15 automatic-threshold cases, public `3d44` specifically replaces the synthetic prompt-token table with 12k/12k/14k and checks actual assistant usage against 10k..19k/10k..19k/15k..20k bounds before the outcome. Main baseline uses synthetic faux-1 context 20k/keepRecent 1 and nominal 6k/11k prompt tokens below the relevant 10k/15k gates; actual runtime input usage was not recorded, so this is a source-consistent fixture mismatch, not a measured causal finding. The separate 80k-model/20%-threshold continuation fixture is not this table repair. Preserve that distinction, unchanged faux/lock provenance and newer main behavior; P178's immutable baseline and independent manual/UI/navigation work neither grant a new repair nor block this carry.
Record each carry's production/public-interface/dependency impact and why its implementation fits accepted main. A genuinely new production repair or compatibility conflict stops that repair for separate finite Root review; it is not included merely because an old CI log failed.

## 3. Set the proposed identity and provenance
Use public `0.10.2.6` and staged package `0.10.2+pi.6` through existing release machinery. Keep workspace npm versions `0.9.8`, upstream claim `0.10.2` and prior Pi counter 5 provenance; do not reset or retrospectively recount fix categories. Update the source Pi identity, applicable package change fragment, release notes and release-engineering records to describe actual integrated behavior and limits.
Carry the central `docs/pi-only-fixes.md` ledger, which is absent on frozen main. Preserve historical origins and distinguish carried public fixes from accepted newer main work and test-only corrections. Mark the new candidate unqualified until exact-byte checks finish; do not copy historical pending/published wording as a current qualification claim. Published `0.10.1`/`0.10.2.5` records remain immutable. Notes carry exactly the unchanged upstream identity, not a new upstream milestone. An identity edit is not a stable bump merge or release authorization.

## 4. Complete resource/input preflight and seal the private source
Resolve source-bound catalog, image platform manifests, npm/uv lock inputs, Python interpreter/uv/runtime/skill files, wheel/APK hashes and required fixture tools. Inventory retained immutable inputs and separately identify missing acquisitions. Record measured compressed/expanded retained-input allocations and current free space. Before launch, record a conservative peak-allocation estimate and its assumptions; record actual peak and final allocations during the admitted preparation/qualification run. An old end-allocation is not a measured peak. Obtain bounded preparation/acquisition admission for missing inputs; metadata reachability is not local availability. Do not require an observed peak for a not-yet-executed run or build a new measurement framework.
Current read-only anchors:
- Catalog `39386892056a676feb7cff071807abb72cbb4e96` is remotely readable; the usual catalog checkout is absent and the retained export is not a Git checkout. An older `01f4` checkout is not this pin.
- Alpine 3.21.10 ARM64 manifest `sha256:e77b401c86e6d0651b12ca45dea812bdf6ffca3b6e16662b7c116180e56ec9f7`, index `sha256:bc21487101ae47172509130ee1092cc273a831968d64b617776d1f69c81e42ab`, compressed layers 3,974,423 bytes.
- Python 3.11.14-slim-bookworm ARM64 manifest `sha256:6458ba7e4e6e69a237c8f02ad8af42dae7ae086225f2d07b8c57cdcfe75f025b`, index `sha256:65a93d69fa75478d554f4ad27c85c1e69fa184956261b4301ebaf6dbb0a3543d`, compressed layers 47,336,189 bytes.
- These are registry metadata, not pulled images. Removed local-only image `64889` is unavailable. Retained Python fixture input allocation of 32 KiB is not a warm wheel cache. The prior Python end-allocation of 467,947,520 bytes is not peak usage. Resolve actual cold/warm bootstrap requirements without using protected caller caches as writable test state.
Run required repository checks for source edits through the candidate's native environment and normal hooks; do not bypass hooks. Keep complete `npm run check` output and separately require `npm run check:test-policy`. If dependency preparation is needed, review it rather than installing into the orchestration kernel or changing dependencies speculatively.
Seal the clean private candidate SHA/tree/parents/ancestry/full diff, source/catalog/version/lock/runtime inputs and intended manifest inputs. Return that identity for Root review BEFORE remote feature push, CI or material qualification resources. Any later source change invalidates the prior source/package binding and must be reviewed before another run; no automatic redispatch.

## 5. Qualify exact source and handle actual failures
After the relevant admissions, run focused suites from their package roots using `npx tsx ../../node_modules/vitest/dist/cli.js --run <exact files>`, not root `npm test`, `npm run dev` or root `npm run build`. Include every modified test file and actual affected behavior. Initial carry-related suite set: `semantic-edges`, `agents-view-mode`, `daemon-agent-connection-reconnect-park`, `daemon-protocol`, `daemon-routed-client`, `daemon-supervisor-eviction`, `interactive-mode-status`, suite `agent-session-autonomous`/`agent-session-compaction`, regression `4685-daemon-client-modes`, and kernel `acp-kernel-features`; refine this set from the final semantic diff and existing compatibility coverage rather than inventing a new suite framework. Include affected package identity/install/update and accepted main regression coverage where the actual diff requires it.
Use the suite harness/faux provider, synthetic state and exact native kernel environment. Process/container/kernel tests must use the admitted isolated placement and resource budget, not the caller's live daemon or credentials. Prove new/modified regression sensitivity by temporarily removing the covered behavior in the isolated candidate, observe the expected failure, restore byte-exactly and rerun. For concurrency/ordering changes run focused direct tests and multiple shuffle seeds, stopping on the first failure; repeat runs are evidence, not retries.
Triage candidate failures individually against actual budget/catalog/input/API and source. Existing CI `48400198733` and P178's unmodified-main threshold failures are diagnostic leads, not candidate failures or repair grants. Preserve xAI identity, P26 shell-catalog, import-boundary and native cleanup failures if still present; propose any new repair separately. Intel's eight-minute wheel-preparation timeout followed a missing-libLLVM warning, but causation is unproven. Do not alter the toolchain, deadlines or assertions without reviewed diagnosis. No live provider calls, real credentials or paid-token tests.

## 6. Run the one admitted nonpublishing CI and bind new packages
Once source and input/resource review is complete and exact push/dispatch admission is granted, publish only the approved candidate branch and dispatch `.github/workflows/ci.yml` once with public version `0.10.2.6` and exact catalog SHA. Do not dispatch the separate release-writing Build Binaries workflow. Inspect existing runs and the SHA admitted by GitHub; uncertainty or a failed run is not permission to dispatch again.
Require all agreed repository/test jobs and all eight native targets on that exact source/catalog/version. Download artifacts once. Rehash every archive, extract and verify executable digests, staged package/public identity and runtime/skill sidecars. Take installer bytes from the same source. Generate and verify manifest/checksums/notes with existing tools; maintain one exact new-bundle subject. Old archives and CI receipts are rollback inputs or explicitly justified prior-source evidence, never proof of the new bytes.

## 7. Check compatibility and the serialized new-package lifecycle
Bind changed public surfaces to actual current source suites and packaged checks. Cover retained extension hooks, custom tool/command behavior, Python-first defaults, saved sessions/user settings and daemon negotiation. Reuse prior Prime Claw/Orca evidence only where source/interface equality justifies it and state its exact prior-source limits; do not claim a new plugin/platform/live integration test or launch a new fleet without the bounded agreed input and admission.
After exact container admission, run at most one owned Docker container at a time, with private HOME/TMP/install/state and read-only immutable inputs. Restrict network to approved fixtures, separating explicitly reviewed dependency preparation from offline qualification. Use real new ARM64 glibc/musl package bytes and immutable public `0.10.2.5` rollback baseline for the agreed checks:
1. CLI install/update, offline rollback after fixture shutdown/connection refusal, reinstall and same-tag repair; verify active executable hashes and protected synthetic settings/auth/extension/skill/session bytes.
2. Real TTY decline/confirm/update/restore with the original session identity/transcript and honest original child exit/settlement observations.
3. Extension hooks, command and actual custom-tool continuity across old/new versions and rollback, using the faux provider and synthetic session.
4. Real persistent default Python: no tool-selection override, two cells reuse state and Python PID, and sidecars/runtime files match the exact candidate source. State warm dependency preparation versus cold runtime creation explicitly.
For every run retain actual original exit/outsidewait/PID0/IO-closed/no-OOM observations and failures. A verifier PASS or forced client reap is not a graceful-exit claim. Seal raw evidence, then remove only exact settled owned containers and attributable disposable payloads; preserve archives/source inputs/rawlogs/receipts and all unrelated resources. Do not prune/restart Docker or mutate foreign-parent/brain/ralph resources.

## 8. Deliver readiness and close the bounded work
Return the five-check report: (1) exact-source automated checks, (2) extensibility/integration compatibility, (3) packaged Docker lifecycle, (4) unchanged upstream 0.10.2 parity provenance with accepted-main/carry mapping, and (5) version/notes/checksum subject identity. Map each result to exact evidence, reuse rationale, tested environments and untested support limits; keep failures explicit. Update only this task's plan/notes/ACs/status through fresh short writer windows as actual evidence permits.
Preserve P230/P68 Done, P80 unresolved, P177/P178 and all unrelated tasks, protected release evidence, GLOBAL5's five-capture cap and P27/PC76/PC79 holds. No sixth legacy capture, sealed-payload reread, entry/export, publication, activation or restart. Code/main merge, further push/CI/acquisition and stable release remain their separate genuine authority boundaries. Do not use those later boundaries to idle on authorized scoped readiness, and do not treat this plan as their approval.
<!-- SECTION:PLAN:END -->
