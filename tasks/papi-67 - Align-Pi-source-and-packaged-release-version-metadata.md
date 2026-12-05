---
id: PAPI-67
title: Align Pi source and packaged release version metadata
status: In Progress
assignee: []
created_date: '2026-12-05T16:53:00Z'
updated_date: '2026-12-05T17:05:00Z'
labels: []
dependencies: []
documentation:
  - docs/product-contract.md
  - docs/pi-release-engineering.md
modified_files:
  - packages/coding-agent/package.json
  - packages/coding-agent/src/config.ts
  - packages/coding-agent/scripts/copy-binary-assets.mjs
  - packages/coding-agent/test/config.test.ts
  - packages/coding-agent/test/assemble-release-archives.test.ts
  - packages/coding-agent/.changes/papi-67-runtime-version.md
  - docs/pi-release-engineering.md
type: bug
ordinal: 67000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
On Pi main `53fd7149dddbd6f0de3b0a661b73c4100d7c8bba`, the source CLI reports `0.9.8` and uses that value as its current version in `prime-agent update --check`. The coding-agent package manifest at that commit still declares `0.9.8`. The approved public Pi version for this rollout is `0.10.0.2`: upstream parity baseline `v0.10.0` plus two independent Pi fixes.

Align the product version metadata and its consumers so source and packaged Pi identify the same approved version, without using a raw four-component version in npm metadata. This is a release-versioning repair, not a parity change or authorization to merge, tag, publish, install on a live host, or restart.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The source launcher and an exact packaged candidate report public version `0.10.0.2` via `prime-agent --version`.
- [ ] #2 `prime-agent update --check` uses that same current public version on both paths; deterministic feed tests distinguish older, equal, and newer Pi revisions and do not install or restart.
- [ ] #3 npm workspace and staged package metadata remain valid and lockstep where required; staged `0.10.0.2` maps to `0.10.0+pi.2` under the documented encoding, without using npm SemVer ordering for public repair revisions.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Trace the source launcher and native/staged CLI into the runtime version and update-check paths. Give Pi source an explicit public identity of `0.10.0.2` separate from npm SemVer, and have `--version` and `update --check` consume the same resolved identity. Honor the exact staged release identity for packaged builds, including preview suffixes where applicable. Reuse existing release metadata/encoding where practical; do not change the updater protocol or channel policy.
2. Check the build/staging and archive verification paths together. Keep workspace versions and lockfiles valid and in lockstep where required, and verify stable staged npm metadata encodes `0.10.0.2` as `0.10.0+pi.2`. If separating fields affects existing native archive checks, keep the existing supported archive behavior and match the public identity against the verified release metadata, not npm precedence. Add a short changelog fragment and document where the Builder advances the source identity.
3. Exercise the actual source launcher and an exact nonpublishing packaged candidate at `0.10.0.2`. Use deterministic isolated feeds with older, equal and newer revisions; prove both entry points report and compare the same public identity without installing or restarting. Run the focused regressions and required repository checks. Record source SHA, package provenance and observed results, and revalidate if source changes.
4. Return the exact candidate and dogfood instructions for after normal review and authorized nonpublishing merge: fast-forward Joe’s clean source checkout to the reviewed main commit and verify with its checkout-local launcher. Do not change Joe’s checkout or running service. Keep the release on hold until Joe confirms source dogfood; no release tag, publication, live install or restart. Keep the DGX Spark distribution test separate from this ticket’s version checks.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Slice 1 selected: resolve runtime VERSION from existing piRelease public identity (including staged preview sequence), record source identity 0.10.0.2 separately from unchanged lockstep npm 0.9.8 metadata, and cover source/staged runtime behavior. Preserve legacy native staging by clearing source Pi identity when explicitly staging a legacy version. Native archive package.json.version encoding plus coordinated installer/local-archive/installed-target validation is a subsequent slice; exact packaged candidate and final dogfood evidence remain outstanding. No release, live install, restart, or primary-checkout change is authorized.

Slice 1 implementation: source package piRelease.publicVersion is 0.10.0.2 while workspace/package-lock npm versions remain unchanged at 0.9.8. Runtime VERSION now takes exact piRelease publicVersion plus optional preview sequence, falling back to package.version for legacy packages. Generic binary version staging clears copied Pi identity before assembly optionally writes the exact selected Pi identity. No wire/feed/channel changes.

Evidence so far (Darwin arm64, Node 25.6.0): ./prime-agent.sh --version reports 0.10.0.2. Focused config and archive suites passed 30/30 (/tmp/papi-67-green.log). Tests run the real source CLI in disposable HOME/cwd with source or staged manifest fixtures and deterministic older/equal/newer stable and preview feeds; only listing/manifest fetches are accepted, settings and session storage stay absent. These staged-manifest tests are not an exact packaged candidate. npm run check passed (/tmp/papi-67-check.log), including test policy, installer, push guard and browser smoke; Biome formatted the two changed test files. Real red evidence: old runtime returned 0.9.8, 0.10.0+pi.2 and 0.10.0-preview.3+pi.2 instead of public identities (/tmp/papi-67-red4.log); legacy archive regression also failed before copied piRelease was cleared (/tmp/papi-67-archive-red.log). Earlier test-harness attempts failed on preload escaping/reporting and the CLI existing stderr output for --version; corrected the harness rather than retrying to green. Additional shuffled and related tests are pending.

Remaining task work: encode native package.json.version as piRelease.packageVersion together with src/cli/native-update.ts local-archive validation, src/utils/native-installation.ts installed-target/rollback validation and install.sh metadata validation. Add focused stable/preview/rollback coverage in those existing suites. Then build and verify an exact nonpublishing packaged 0.10.0.2 candidate, record clean source/package provenance, and provide post-review nonpublishing-merge source dogfood instructions. No acceptance criterion is yet fully checked. Release stays on hold for Joe source dogfood; DGX Spark distribution testing remains separate.
<!-- SECTION:NOTES:END -->
