---
id: PAPI-52
title: User-invoked update from local archive with explicit source
status: Ready for Merge
assignee: []
created_date: '2026-11-22T22:19:00Z'
updated_date: '2026-11-30T15:35:00Z'
labels: []
milestone: m-0
dependencies: []
references:
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/763094e1b6a7c17450ee8399b06cda1853847ca5/crates/pa-cli/src/update_flow/update_command.rs
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/6cd28f90e2391441850485c94b3ff099f579ef7a/scripts/assemble-release-archives.mjs
documentation:
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/dfba53a40c277c8341930024b014ffbdaf7e1e68/docs/upstream-feature-inventory.md#commands-installation-and-terminal-controls
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/ee730d792c0706215e3fcdb6754bd2dcd2a26e60/docs/pi-release-engineering.md#native-install-update-and-repair-papi-61
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/9303bb745e37a9f904880628ab5679cc35aa5a3d/docs/pi-release-engineering.md#native-install-update-and-repair-papi-61
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/b310ea3a66ae94b9036dfd520a0a2cc6262323e0/docs/pi-release-engineering.md#native-install-update-and-repair-papi-61
modified_files:
  - docs/pi-release-engineering.md
  - install.sh
  - packages/coding-agent/test/native-installer.test.ts
  - packages/coding-agent/src/utils/pi-release-discovery.ts
  - packages/coding-agent/test/pi-release-discovery.test.ts
  - README.md
  - docs/upstream-feature-inventory.md
  - packages/coding-agent/src/cli/command-registry.ts
  - packages/coding-agent/src/cli/native-update.ts
  - packages/coding-agent/src/cli/public-command.ts
  - packages/coding-agent/src/package-manager-cli.ts
  - packages/coding-agent/test/public-command.test.ts
  - packages/coding-agent/.changes/papi-52-local-archive.md
type: feature
ordinal: 52000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
v0.10.0 check, archive and source paths; same Pi parser excludes --archive and --source. This is the CLI ingress, not a claim that Pi installer cannot consume local content. No arbitrary source policy, npm bridge, live updates, publish or activation authorizations. Independent from read-only check.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 In disposable installer-owned fixture valid Pi payload + Pi source stages intended version and keeps rollback.
- [x] #2 Invalid/inconsistent payload or unsupported source fails with old version intact.
- [x] #3 Subsequent channel lookup retains intended Pi release origin, not upstream Rust.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Adapt released v0.10.0 direct-update behavior (`763094e1b6a7c17450ee8399b06cda1853847ca5`, `update_flow/update_command.rs`) to Pi native release archives. Add `prime-agent update --archive <local-tar.gz> --source <Pi-release-origin>` and help. Require both operands and reject missing or duplicate values, unsupported source, and ambiguous channel/rollback/check combinations before update-side effects. Keep ordinary channel, rollback, and legacy package-target behavior. Use the canonical Pi GitHub Releases origin, not user-provided fetch destinations, arbitrary origins or upstream Rust.
2. Add a direct input to the existing native update planner and installer path; require a valid writable installer-owned current release. Use the local archive bytes, not a latest-channel selection or a re-download of the archive. Check Pi identity, target platform and internal version consistency using the existing release contracts. Prefer validating the exact archive against its Pi tag manifest and platform digest before probing any payload executable; keep candidate bytes private and consistent across validation and installation. Reuse the verified installer flow, safe staged extraction, existing version/help probes, expected-current guard, and rollback transaction. Do not run an installer supplied by the archive or fall through to Node. Record the canonical Pi origin with the installed release; leave stable/preview preferences unchanged and keep ordinary Pi channel discovery. No new daemon protocol or automatic background update behavior.
3. Keep shared changes narrow: PAPI-51 owns the read-only check branch (before the archive/source path) and its help/test hunks; PAPI-52 owns the paired archive/source path before legacy target detection. PAPI-50 has separate telemetry hunks. Add separate help/test entries and an archive-specific inventory note, README usage, and a coding-agent changelog fragment. No cross-ticket dependency or shared-main changes.
4. Run `npm run check` and relevant focused package Vitest files (`test/public-command.test.ts`, `test/native-update.test.ts`, `test/native-installer.test.ts`, plus any other modified test). Use disposable installer-owned fixtures and faux Pi release metadata: valid local Pi payload selects the intended version and retains a working rollback; invalid/inconsistent payload and unsupported source leave the current/previous pointers intact, without probing unchecked bytes; subsequent lookup still uses Pi stable/preview origin as selected. Exercise normal update/rollback ingress and the parser rejection paths. Record exact commands, results and fixture/platform limits. No release, live update, activation or live daemon restart.

First execution slice: exercise local payload input at the verified Pi installer boundary using an exact current target and manifest-derived checksum, without changing the public CLI. Follow up with public ingress, canonical tagged manifest selection and safe installer selection; a target tag predating the local input must not silently redownload.

Public slice implemented and validated on the isolated Episode branch. The older “Remaining” note above records the prior exact-tag-only checkpoint. Next: owner reviews the published candidate and composes the shared CLI/help hunks with PAPI-51 check-first and PAPI-50 telemetry; no integration or live activation in this Episode.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Installer-only checkpoint published at code ee730d792c0706215e3fcdb6754bd2dcd2a26e60. Internal --local-archive stages local bytes under the existing installer lock, verifies the pinned Pi manifest digest before extraction/candidate probes, preserves the previous release, and records the Pi repository origin. Disposable Darwin arm64 fixture covered success and offline rollback, wrong digest (no candidate probe), wrong executable version, and stale current (no candidate probe); both links stay unchanged on failure. No archive or inventory download on this path.
Validation: npm run check passed, including pre-commit. From packages/coding-agent: ../../node_modules/.bin/tsx ../../node_modules/vitest/dist/cli.js --run test/native-installer.test.ts test/native-update.test.ts test/public-command.test.ts --sequence.shuffle --sequence.seed=52 (188 passed, 1 pre-existing real-archive case skipped; no compiled archive supplied); native-installer alone -t PAPI-52 with seed 5202 (4 passed). An isolated mutation disabling digest/version/current guards failed the three corresponding rejection cases at their success-status assertion; temporary artifacts removed. The first run exposed test probe markers shared between cases; fixed with per-case paths.
No acceptance boxes checked yet: public --archive/--source, exact-tag manifest and installer selection, unsupported-source and subsequent channel lookup integration remain. Older tagged installers reject the internal flag; do not silently fall back to downloading the archive. No live install, release, or activation.

Exact-tag discovery checkpoint 9303bb745e37a9f904880628ab5679cc35aa5a3d: `discoverPiReleaseByTag` checks the canonical Pi releases-by-tag endpoint and that same tag’s manifest. It reuses the normal channel release asset and digest checks without enumerating channels, fetching installers/archives, or selecting a fallback. No CLI or installer behavior changed. PAPI-51 check-first/mixed-flag and PAPI-50 shared hunks remain outside this slice.
Validation: `npm run check` exited 0 including pre-commit and the esbuild browser bundle smoke (not interactive browser UAT). From `packages/coding-agent`: `../../node_modules/.bin/tsx ../../node_modules/vitest/dist/cli.js --run test/pi-release-discovery.test.ts test/pi-release-version.test.ts test/native-update.test.ts` (64 passed). Injected fetch fixtures only; no live release/assets, compiled archive, install or activation. With the exact-tag URL replaced by a list URL in a disposable copy, six exact-path cases failed and invalid-tag no-fetch still passed; temporary copies removed. Static review found no material issue.
Remaining: pair `--archive` / `--source` at public ingress; consume the exact-tag helper, verify installer bytes/support and fail clearly on older installers without an archive download; validate staged Pi/package identity against the selected release before activation at an existing boundary; enforce whole-value local SHA-256 and prove unchanged current/previous links on metadata mismatch, rollback and subsequent Pi channel lookup. No acceptance boxes checked.

Public local-archive code candidate: b310ea3a66ae94b9036dfd520a0a2cc6262323e0. All three criteria are evidenced in the disposable installer-owned Darwin arm64 fixture: paired public flags select the exact Pi tag and compatible verified installer; preview install retains both rollback and the stable channel preference; offline rollback and subsequent canonical stable feed update succeeded. Missing/duplicate/mixed arguments and unsupported source perform no update; malformed manifest, inconsistent staged metadata, incompatible installer and invalid digests leave the previous and current links intact. No archive or checksum-inventory download or installer fallback on the local path.
Validation: `npm run check` passed (including pre-commit and browser bundle smoke, not interactive browser UAT). From `packages/coding-agent`: `../../node_modules/.bin/tsx ../../node_modules/vitest/dist/cli.js --run test/native-installer.test.ts test/native-update.test.ts test/public-command.test.ts test/pi-release-discovery.test.ts --sequence.shuffle --sequence.seed=5204` (230 passed, 1 pre-existing real-archive case skipped). Disposable mutations caused each of five intended rejection tests to fail; temporary copy removed. No live installation, release or daemon restart.

Platform-identity revision ec0c726727c03fae3751779db90433d93fadaf09: the local archive updater passes the platform verified by the tagged manifest to the installer. The installer rejects a mismatch before its staging, executable probes or activation. The updater requires the v2 local-archive capability marker, so an earlier installer cannot bypass the check. A disposable public CLI regression proved that current, previous and public links and installed release directories stay unchanged, with no archive or inventory download. Removing the guard in a disposable copy let the fixture update succeed and made the regression fail; the copy was removed. Normal downloads, channel behavior, rollback and shared CLI hunks were unchanged.
Validation: `npm run check` and pre-commit passed (including browser bundle smoke, not interactive UAT). From `packages/coding-agent`: `../../node_modules/.bin/tsx ../../node_modules/vitest/dist/cli.js --run test/native-installer.test.ts test/native-update.test.ts test/public-command.test.ts test/pi-release-discovery.test.ts --sequence.shuffle --sequence.seed=5283` (231 passed, 1 existing real-archive case skipped). The same runner with `--run test/native-installer.test.ts -t PAPI-52 --sequence.shuffle --sequence.seed=5284` passed all 19 selected tests. No live installation or restart.

Integration finding: PAPI-51 landed on published main ef8227e45e13b345b4023fbc307c53a640186093. PAPI-52 standalone ec0c726727c03fae3751779db90433d93fadaf09 is accepted on its prior target, not validated on this one. In the existing Episode resolve the overlapping dispatcher and update help hunks, preserving check-first (including the interactive/coordinator shortcut exclusion), archive/source before legacy parsing, telemetry and ordinary update/rollback. Run the agreed combined CLI and disposable archive checks before reporting a successor tuple. No merge to main authorized.

Combined validation for PAPI-52 Episode commit `e9ba6877ce1d3724a7b4087e6e5bd12c16a04c0f` against exact published `main` `ef8227e45e13b345b4023fbc307c53a640186093`. The merge preserves the interactive/coordinator shortcut exclusion for `--check`, check-first dispatch, archive/source forwarding before legacy parsing, both update help entries, telemetry, ordinary updates and rollback. Disposable installer-owned fixtures verified metadata-only checks in normal and interactive-child mode, coordinator+check and archive/source mixed with check (alone or paired, both orders) rejected before metadata lookup or installer downloads with release links unchanged, valid local archive installation, offline rollback and follow-up on the canonical Pi stable feed. No live install, activation, restart, release or merge to main.
Validation: `npm run check` and pre-commit passed (browser bundle smoke only). `cd packages/coding-agent && ../../node_modules/.bin/tsx ../../node_modules/vitest/dist/cli.js --run test/native-installer.test.ts test/native-update.test.ts test/public-command.test.ts test/pi-release-discovery.test.ts --sequence.shuffle --sequence.seed=5253` passed 263 tests with one existing real-archive case skipped. `cd packages/coding-agent && ../../node_modules/.bin/tsx ../../node_modules/vitest/dist/cli.js --run test/native-installer.test.ts test/public-command.test.ts -t 'PAPI-52 keeps|PAPI-52 rejects mixed|documents the read-only' --sequence.shuffle --sequence.seed=5254` passed all 11 selected tests. In isolated network-denied copies, breaking check-first dispatch, dropping the shortcut exclusion or removing archive help each caused the expected assertion failures.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Implemented verified local archive updates for managed Pi installations using the canonical Pi GitHub Releases source. The disposable public CLI fixture proves exact local installation, offline rollback, later Pi channel selection and rejection without changing release pointers. Published as an isolated code candidate; integration review remains with the owning Conversation.
<!-- SECTION:FINAL_SUMMARY:END -->
