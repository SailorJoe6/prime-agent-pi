---
id: PAPI-1
title: Establish v0.9.x bug-fix intake and audit upstream releases
status: In Planning
assignee: []
created_date: 2026-10-28 20:14
updated_date: '2026-12-06T22:30:00Z'
labels: []
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases
  - https://github.com/SailorJoe6/prime-agent-pi
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/commit/a1faacd53ac4473a75de1d434afaf50945c2f647
  - https://github.com/SailorJoe6/prime-agent-upstream
ordinal: 1000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
## Context

Prime Agent Pi is the independent TypeScript/pi product in `SailorJoe6/prime-agent-pi`, with full upstream ancestry and the current validated runtime baseline `cwd-fix-v0.9.8-r1` at `a1faacd53ac4473a75de1d434afaf50945c2f647`. Its product `main` remains TypeScript. Rust upstream development and the separate `SailorJoe6/prime-agent-upstream` mirror provide provenance and applicability signals; they are not mechanically mergeable product branches and do not authorize Rust adoption.

Prime Agent Pi may evolve through evidence-backed local fixes, applicable upstream fixes, and separately approved enhancements. This task covers only the maintenance intake for bug fixes. Product versioning, package and command identity, feature governance, release cadence, distribution, and replacement automation require separate decisions and tasks.

## Outcome

Establish a durable, repeatable bug-fix intake process for Prime Agent Pi and use it to audit upstream stable releases `v0.10.0`, `v0.10.1`, and `v0.10.2`. Produce a complete applicability ledger that identifies which upstream fixes are architecturally irrelevant, already safe, potentially applicable, reproduced in the TypeScript product, or ported and verified. Define how confirmed upstream-applicable and locally discovered defects become separately reviewable provider-native bug tasks.

This task establishes the intake process and performs the initial audit. It does not implement a candidate fix, decide the product roadmap, create a maintenance branch, modify automation, or publish a release.

## Required behavior

- Verify and record upstream stable releases `v0.10.0`, `v0.10.1`, and `v0.10.2`, including peeled commits, publication dates, immutable references, and the audit cutoff.
- Inspect release notes, commits, linked issues or pull requests, and regression tests so the inventory is not limited to changelog wording.
- Use stable upstream releases as the recurring intake trigger. Upstream `main`, nightlies, and release candidates may provide supporting provenance for a stable fix but do not independently enter the ledger or product release queue.
- Record every bug fix from each audited release exactly once in a canonical version-controlled Markdown ledger under `docs/maintenance/`. Each entry must include immutable upstream provenance, observable symptom, intended invariant, affected Rust subsystem, analogous TypeScript/pi surface, applicability classification, supporting evidence, and next action.
- Use these classifications: Rust-only or architecturally irrelevant; already safe in TypeScript; potentially applicable and needing reproduction; reproduced and requiring a TypeScript fix; ported and verified. Do not claim a stronger classification than the evidence supports.
- For every potentially applicable fix, identify exact TypeScript paths and a concrete reproduction or regression-test strategy. For every reproduced defect, create a separate provider-native bug task before implementation.
- Document the same regression-first flow for locally found defects: capture reproduction and root cause, prove a focused regression test fails without the behavior, implement the smallest justified fix, run required validation, and pass the applicable compatibility gates.
- Describe the current repository topology accurately: `SailorJoe6/prime-agent-pi` product `main` is TypeScript; `SailorJoe6/prime-agent-upstream` preserves upstream/Rust provenance; immutable downstream release tags and rollback evidence remain preserved. Do not create or repoint branches in this task.
- Make the ledger straightforward to extend when another stable release appears without duplicating prior entries or automatically modifying code, tasks, automation, branches, tags, installations, or releases.

## Constraints

- This task governs bug-maintenance intake, not the complete product scope. It must not prohibit separately approved enhancements or silently decide unresolved product policy.
- Port behavior and invariants, never Rust code mechanically. Similar wording alone is not applicability evidence.
- Preserve daemon protocol compatibility. Any future wire change must follow the repository capability and version rules.
- Any future code fix must follow repository test policy, run each modified focused test directly, prove the regression test can fail, pass `npm run check`, and retain applicable Orca, Prime Claw, extension, and Python-first behavior.
- Both retired maintenance automations remain disabled. Do not modify, re-enable, repurpose, or replace them in this task.
- Do not install, stage, activate, restart, or migrate the validated runtime.

## Non-goals

- Defining product versioning, package or CLI identity, distribution, feature admission, release cadence, or contributor governance.
- Implementing a candidate bug fix or enhancement.
- Creating a maintenance branch, cutting a release, or choosing the next release number.
- Changing the product default branch, rewriting history, or altering immutable release provenance.
- Building replacement maintenance automation.
- Adopting Rust architecture or treating upstream moving branches as independent intake releases.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The audit records stable releases `v0.10.0`, `v0.10.1`, and `v0.10.2`, their peeled commits and publication dates, immutable references, and a clear audit cutoff.
- [ ] #2 Every bug fix in those releases appears exactly once in a canonical version-controlled Markdown ledger under `docs/maintenance/` and is traceable to release notes plus its strongest available commit, issue, pull-request, or regression-test evidence.
- [ ] #3 Each ledger entry states the language-independent symptom and invariant, identifies the analogous TypeScript/pi code surface, records one defined applicability classification, and cites evidence sufficient for that classification.
- [ ] #4 Rust-only and already-safe conclusions cite concrete architectural or TypeScript evidence; potentially applicable items identify exact TypeScript paths and a reproducible investigation or regression-test strategy.
- [ ] #5 Any defect proven to affect Prime Agent Pi has its own provider-native bug task and is not implemented as part of this audit task.
- [ ] #6 The documented local-defect workflow requires reproduction, root-cause evidence, a regression test proven red without the fix, the smallest justified change, focused validation, `npm run check`, and applicable Orca, Prime Claw, extension, and Python-first compatibility verification.
- [ ] #7 The ledger and process describe the repository topology correctly: `SailorJoe6/prime-agent-pi` product `main` is TypeScript, `SailorJoe6/prime-agent-upstream` is provenance only, and immutable downstream releases and rollback evidence remain preserved; no branch is created or repointed by this task.
- [ ] #8 The task leaves product versioning, package and command identity, feature governance, release cadence, distribution, replacement automation, and release-number decisions explicitly outside its scope rather than silently deciding them.
- [ ] #9 The intake triggers only from stable upstream releases and can append a later stable release without duplicating prior entries or automatically modifying code, tasks, automation, branches, tags, installations, or releases; moving branches, nightlies, and candidates are supporting provenance only.
- [ ] #10 Both retired maintenance automations remain disabled and unchanged, and no Prime Agent build is installed, staged, activated, restarted, or migrated.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Pin and record immutable upstream stable provenance and the exact Pi candidate for each version. Follow Joe’s corrected order: complete v0.10.0 applicability evidence first for PAPI-68; then v0.10.1 and v0.10.2 separately, appending later stable versions through current v0.10.7 as version-indexed intake, never as a gate for an earlier release. Preserve older validated source and published release identities. Coordinate with PAPI-24 feature owner; do not sweep later main into the .0 candidate.
2. Reconcile each release’s notes/fragments, stable-range commits, linked PRs/issues and regression tests into a deduplicated symptom-level ledger under docs/maintenance/. Start from retained read-only corpus (605 uniquely partitioned .0–.7 commits; .0 has161 commits and94 symptom/routing inputs), but do not treat lexical census or unadjudicated inputs as complete applicability evidence. Split bundled fixes and record release/tag/peeled SHA/date, exact upstream source/test provenance and audit cutoff.
3. For each .0 fix first, state observable symptom/invariant and exact analogous TS/Python path at release169f689b plus reviewed repairs. Classify only with evidence: Rust-only/architecturally irrelevant; already safe; potentially applicable with concrete reproduction strategy; reproduced needing separate task; ported and verified. Do not cite later-main implementations as safe at the isolated .0 source. Close the six bounded .0 applicability groups with their concrete findings, tested-safe/architecture-specific evidence and explicit coverage limits; enumerate any unadjudicated symptom rows, without blanket deferral or parity signoff.
4. Keep proven repair implementation outside PAPI-1: PAPI-70 records local named-file restore data loss (upstream first fixed .2, independently reproduced at .0); PAPI-71 records released .0 ACP truncation stop reason. PAPI-72 records the separately reproduced .0 raw-fd/process-handle restore case; one repl.py implementor handles70/72 to avoid overlap. PAPI-73/75 own terminal-stream completion/retry, PAPI-74 artifact traversal, and PAPI-76 saved-view deleted-child spend. Publish each specification before isolated implementation, preserve red/green regression and root-cause evidence, and link reviewed integrated exact candidates back into the ledger. New proven .0 defects receive separate finite tasks; later-version deltas remain in their own queues.
5. Record bounded dispositions: S6auto_one fails at inherited depth1 and passes at root depth0 on exact .0 repair and later main; root-only refine suppression is intentional, so the fixture weakness is not evidence of a supported root-session .0 runtime defect. Slack first ships .1, issuer normalization .2 and live-model catalog fixes .7; catalog source generation/registration already exists. Missing Pi release assets do not establish absent source capability. Preserve explicit evidence limits and create a separate fixture task if needed, not a production guard weakening.
6. Document the repeatable stable-only/local-defect intake flow: reproduce/root cause, separate native bug, red-without-fix, minimal justified behavior change, each modified focused test run directly (and deterministic shuffled repetitions for ordering/process changes), npm run check and test-policy, applicable extension/Orca/Prime Claw/Python-first/state/protocol compatibility, independent review and exact-candidate integration approval. Tests use disposable state and faux providers, never live credentials. Plans and investigative techniques remain revisable means.
7. Review the ledger for exact-once symptom coverage, traceability, unsupported exclusions and unresolved items, and publish the audit’s own docs-only candidate through its separately coordinated review/integration path. PAPI-1 neither implements repair code nor authorizes branch topology changes, automation, version bumps, packages, publication, installation or runtime action. Preserve both retired maintenance automations disabled and unchanged. Product contract remains standing policy; PAPI-68 separately owns exact versioned .0 release qualification. Do not wait for whole .7 catch-up or claim .0 parity closed before its finite applicability work and proven fixes are resolved.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
### v0.10.1 — named source dispositions

Upstream stable `8aac8692456c00c01d4e53e60e6d3347a3506559`; Pi `main` evidence pin `4bd5f3d11a0576ee06aff0c1ea7d7e120d6bb651`. Original m-1: 13/13 Done. This is a bounded disposition, not full applicability signoff or release qualification.

- **#3526**, REPL head/tail: PAPI-9 `e59a686df6ab21877503dd8e099f8bd0168ddcc1` is ancestral. Exact-pin code retains a bounded prefix and rolling suffix with an omission marker. Prior prefix-only observation does not apply to this pin. Existing regression retained; no rerun for this audit.
- **#3616**, configured MCP client and callback: PAPI-48 covers configured clients using a fixed loopback redirect on both legs, conflict without fallback, and omission retaining dynamic callback. Offline evidence only; not proof of Slack discovery or registration.
- **#3660**, built-in Slack: upstream compiles its Slack entry independent of catalog downloads. With normal `catalog:assets` generation from real catalog `39386892056a676feb7cff071807abb72cbb4e96` (MCP SHA-256 `522afc14718342083874517e0040c38f9b7a131ebfcd84c3ad9e78879605737c`), Pi’s real service picker listed 69, Slack search returned zero, and Vercel returned one. The parser accepts the upstream metadata shape, but listing and authorized desktop OAuth wiring are not supplied by this source/input pair. Tracked in PAPI-78. Other catalog pins, authorized registration access, and live connection are not established by this check.
- **#3631/#3632 and #3713**, Factory: PAPI-63 records selected Resume with retained work and owner-only milestones/paused counts via offline proof. Independent-worker death respawn differs from Pi’s shared DaemonMode topology: losing that process also loses the Factory executor. Source-based non-applicability rationale retained; no replacement or live recovery proof. Historical depth-1 S6 is not a demonstrated supported-root defect.
- **Related m-1 evidence:** PAPI-69 verifies the actual compaction request prompt, not live model compliance. PAPI-24 closes bounded opt-in shell yielding on its supported path with exact-pin focused proof; full REPL 125/128 with three documented unchanged failures. #3828 first shipped in v0.10.3 and is separate.

Remaining bounded closeout: PAPI-78 actual source/generated catalog listing and legitimate supported registration/wiring proof; verify exact inclusion of accepted PAPI-71–77 v0.10.0 corrections when integrated into the v0.10.1 source, without duplicate implementations or waiting for v0.10.0 publication. Do not treat the screening ledger as signed-off dispositions or require Builder’s later archive qualification to adjudicate source parity.

### v0.10.1 — bounded evidence closeout on published main

Compared with upstream stable `8aac8692456c00c01d4e53e60e6d3347a3506559`. Published Pi `main` `ace8a55cf3fa2e217edc5e5517d6070d8afbb283` has parents `4bd5f3d11a0576ee06aff0c1ea7d7e120d6bb651` and `fcb3bb7f88e31be8b42d33d1f26136e80c9993e2`. Verified ancestry of the accepted v0.10.0 sources: PAPI-71 `c97dd4a3805f8dae034f4bc2e4016096fabbaac2`, PAPI-72 `7b575c68dc0fd6cb5cd0dd18b13a682bda8f526c`, PAPI-73/75 `b8956d072b5a7b30bcbdf4f52792b15ec63fae6c`, PAPI-74 `3948b6db260c8ca54045444b323fc5432891ed03`, PAPI-76 `e88d2afa370dc714a1221b48e492be68f743fa8e`, and PAPI-77 `c9c65703b93e644038ef96680008864a0249b8d1`. The accepted combined tree carries the ACP and registry test-only repairs. Inheritance is resolved; no repeat implementation. PAPI-76 evidence covers RLM deletions with retained transcripts, not permanent unlink.

- #3526: addressed by ancestral PAPI-9; bounded head and rolling tail with omission marker. Existing regression evidence, not rerun here.
- #3616: configured-client callback behavior addressed by PAPI-48 on the offline path described above; this is not a Slack registration or discovery fix. Workspace consent is separate (PAPI-49).
- #3631/#3632 and #3713: PAPI-63 covers selected-item Resume with retained work and owner-only milestones/paused counts on the tested paths. Upstream's independent dead-worker replacement is not applicable to Pi's shared DaemonMode path: upstream can lose a per-session worker while the Factory executor stays alive to replace it; Pi runs the executor and these sessions in the shared daemon, so losing that process removes the executor too. This disposition concerns that topology only, not whole-daemon crash recovery, replacement behavior, live recovery or historical depth-1 S6.
- PAPI-69 proves the compaction request carries outstanding work, not live model compliance. PAPI-24 closes the supported opt-in shell-yield path; its prior test limits stand. #3828 first shipped in v0.10.3, not v0.10.1.
- #3660 / PAPI-78: confirmed Slack discovery gap at the original source/catalog pin above; scoped MCP source directories did not change through integrated main, but no current-pin probe was run. Default discovery and authorized desktop OAuth wiring remain unfinished. Exact PAPI-78 notes `84208e91c0c8189204d421909dfe15a68d12194d` record the external registration permission/configuration boundary; native status remains In Progress and the existing Episode is paused. No fixture stands in for permission or a live connection.

Published Backlog before this note (`0f65f84fa8481e969aa5e1d855607913c6703d43`): m-1 has 13 Done and one In Progress (PAPI-78); PAPI-24 and PAPI-69 are separately Done. This closes the named disposition and inheritance evidence only. Slack is the only confirmed open implementation gap in this bounded set, not proof there are no others. The 128 retained screening inputs are historical research, not adjudicated fixes or a separate finite closeout requirement. Existing daily upstream intake will route any newly evidenced supported-path gap by its first stable version; no row-by-row replay. This is not a full parity or release qualification claim.
<!-- SECTION:NOTES:END -->
