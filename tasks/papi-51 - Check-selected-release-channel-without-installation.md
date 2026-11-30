---
id: PAPI-51
title: Check selected release channel without installation
status: Ready for Merge
assignee: []
created_date: '2026-11-22T22:19:00Z'
updated_date: '2026-11-30T15:16:00Z'
labels: []
milestone: m-0
dependencies: []
references:
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/763094e1b6a7c17450ee8399b06cda1853847ca5/crates/pa-cli/src/update_flow/update_command.rs
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/6cd28f90e2391441850485c94b3ff099f579ef7a/packages/coding-agent/src/cli/command-registry.ts
documentation:
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/dfba53a40c277c8341930024b014ffbdaf7e1e68/docs/upstream-feature-inventory.md#commands-installation-and-terminal-controls
  - docs/pi-release-engineering.md
modified_files:
  - packages/coding-agent/src/cli/public-command.ts
  - packages/coding-agent/src/cli/command-registry.ts
  - packages/coding-agent/test/public-command.test.ts
  - packages/coding-agent/.changes/papi-51-update-check.md
  - docs/pi-release-engineering.md
  - docs/upstream-feature-inventory.md
type: feature
ordinal: 51000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
v0.10.0 check, archive and source paths, 763094e1:crates/pa-cli/src/installer_update.rs; Pi 6cd28f90:packages/coding-agent/src/cli/public-command.ts update option set excludes --check. Existing startup notices/rollback not missing.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Current vs newer Pi manifest yields distinguishable verdict.
- [x] #2 Stable ignores preview unless selected.
- [x] #3 No install, restart or channel-setting writes.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Add `prime-agent update --check [--preview|--stable]` to the public update parser/help (keep the existing `--nightly` alias for preview). Handle check before the install/rollback path. Reject conflicting channel flags and combinations with changing installation modes (`--force`, `--rollback`, archive/source) before lookup. Leave ordinary update and rollback behavior unchanged. See upstream v0.10.0 `763094e1` (`installer_update.rs` and `public_command.rs`) for the read-only intent, not the Rust distribution mechanism.
2. Treat explicit channel flags as invocation-only overrides, otherwise read the saved Pi preference and default to stable. Reuse `getLatestPiRelease` and the Pi update-candidate policy in `utils/version-check.ts` so checks query only Pi-owned metadata with existing preview and version ordering. Report running version, selected channel, latest version and whether an update is available. Report missing/invalid/unreachable metadata as a failed check, never as current. Do not download payloads, require an installer-owned checkout, save settings, stage/rollback, contact the daemon to restart, or add npm/upstream fallback.
3. Use the existing public-command tests and Pi release-feed fixture to exercise current vs newer, stable excluding a higher preview, selected preview (saved and explicit), temporary stable override, lookup failure and mixed-action rejection. Prove settings/installation remain unchanged and only release metadata is fetched; no real daemon, installer, or network release calls. Run modified package test files directly, `npm run check`, and `npm run check:test-policy`. Add a coding-agent changelog fragment and a check-specific parity inventory line. Keep help/test/inventory edits separate from PAPI-50 telemetry and the adjacent PAPI-52 archive/source branch.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Public-command suite passed 95/95, including 17 PAPI-51 cases. Disabling the check handler made all 16 behavior cases fail (help remained intact); the handler was restored exactly. npm run check passed, including test policy, type checking, installer, push guard and browser smoke. Fixture coverage used only the listing and selected manifest, preserved settings bytes or their absence, and never invoked package update or daemon routing; no live release or install was exercised.

Owner review (Request Changes): the --stable override fixture on 0c9fd98b4960f773fb204cb8d73d8c2a2be66e9e stores updateChannel:"preview", which is not the canonical persisted opt-in and can collapse to the stable default. Set the saved preference to "nightly"; require stable-only manifest fetch, no installation, and unchanged saved nightly bytes. Demonstrate a failing negative control that ignores explicit --stable, restore production code, and run the modified test file and applicable checks. Test-only unless this reveals a product defect. Merge remains on hold.

Review revision for 0c9fd98b4960f773fb204cb8d73d8c2a2be66e9e: the --stable override fixture now starts with persisted updateChannel "nightly". It asserts only the listing and stable manifest are fetched, no package update or daemon command runs, and saved settings bytes are unchanged. Negative control ignoring explicit --stable selected preview and failed this one case (16 other PAPI-51 cases passed); production code was restored exactly. Full public-command.test.ts passed 95/95 and npm run check passed on the restored, test-only diff.

Owner integration finding: published main advanced to 64c0b775db960af7fb1d64a59310ea70c19a24cc after PAPI-50. Candidate fcc45f877b44735202a06d1954848a76dd6e3278 needs isolated integration; merge-tree reports conflicts in public-command.test.ts and docs/upstream-feature-inventory.md. Preserve both features and inventory rows. Keep real SettingsManager with an isolated agent directory for persisted channel checks, separate from PAPI-50 routing settings spy. Run the full public-command test file and project checks; report the tested successor. No merge to main.

Integration validation: resolved the public-command.test.ts and upstream-feature-inventory.md overlaps between Episode fcc45f877b44735202a06d1954848a76dd6e3278 and published main 64c0b775db960af7fb1d64a59310ea70c19a24cc, preserving both telemetry and the read-only update check. The update-check suite uses real SettingsManager in a temporary agent directory separate from the routing spy; telemetry dispatcher fixtures remain intact. Full public-command.test.ts passed 100/100 and npm run check passed without fixes on resolved Git tree 80c47769990981470de72ae36c5411c449d98caa. No live release, installation, restart, or telemetry delivery was tested.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Added CLI-only prime-agent update --check using Pi release metadata and existing ordering. Reports the running, selected-channel latest version and availability; saved channel is read-only and explicit overrides are temporary. Check mode rejects conflicting or install-changing flags and returns nonzero when metadata is unavailable.
<!-- SECTION:FINAL_SUMMARY:END -->
