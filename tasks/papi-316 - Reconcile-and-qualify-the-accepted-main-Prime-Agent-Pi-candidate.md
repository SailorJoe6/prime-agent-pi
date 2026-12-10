---
id: PAPI-316
title: Reconcile and qualify the accepted-main Prime Agent Pi candidate
status: In Design
assignee: []
created_date: '2026-12-10T02:35:00Z'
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

Resolve exact source/catalog/image/wheel/runtime pins, sizes, available inputs and measured peak allocations before CI/container launch; separately review missing acquisition. At most one owned container runs at a time, with private HOME/TMP/synthetic state, read-only immutable inputs and network restricted to approved fixtures/preparation. Preserve original exit/outsidewait/PID0/IO-settlement evidence and remove only exact settled owned resources after evidence sealing. No unavailable old local-image assumption, unrelated brain/ralph/foreign-parent resources, Docker restart, prune or force. GLOBAL5 legacy capture cap and P27/PC76/PC79 holds remain unchanged; no sixth legacy capture, entry/export or sealed-payload reread.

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
