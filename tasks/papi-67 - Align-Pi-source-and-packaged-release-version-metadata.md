---
id: PAPI-67
title: Align Pi source and packaged release version metadata
status: In Progress
assignee: []
created_date: '2026-12-05T16:53:00Z'
updated_date: '2026-12-05T17:35:00Z'
labels: []
dependencies: []
documentation:
  - docs/product-contract.md
  - docs/pi-release-engineering.md
modified_files:
  - docs/pi-release-engineering.md
  - install.sh
  - packages/coding-agent/.changes/papi-67-runtime-version.md
  - packages/coding-agent/package.json
  - packages/coding-agent/scripts/copy-binary-assets.mjs
  - packages/coding-agent/src/cli/native-update.ts
  - packages/coding-agent/src/config.ts
  - packages/coding-agent/src/utils/native-installation.ts
  - packages/coding-agent/test/assemble-release-archives.test.ts
  - packages/coding-agent/test/compiled-artifact.test.ts
  - packages/coding-agent/test/config-native-update.test.ts
  - packages/coding-agent/test/config.test.ts
  - packages/coding-agent/test/native-installer.test.ts
  - packages/coding-agent/test/native-update.test.ts
  - scripts/assemble-release-archives.mjs
  - scripts/check-installer.mjs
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
- [x] #1 The source launcher and an exact packaged candidate report public version `0.10.0.2` via `prime-agent --version`.
- [x] #2 `prime-agent update --check` uses that same current public version on both paths; deterministic feed tests distinguish older, equal, and newer Pi revisions and do not install or restart.
- [x] #3 npm workspace and staged package metadata remain valid and lockstep where required; staged `0.10.0.2` maps to `0.10.0+pi.2` under the documented encoding, without using npm SemVer ordering for public repair revisions.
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

Slice 1 published code candidate: aecda18720c481e448c2b37ac6fa673af238787b on JLanders/prime-agent-papi-67-episode-23a1f24a; git push succeeded and git ls-remote returned that exact SHA. Code checkout is clean. Commit carries Legacy-Publication: skip for any later explicitly authorized nonpublishing fast-forward; this Episode did not merge or publish a release. Exact committed checkout-local ./prime-agent.sh --version revalidated as 0.10.0.2.

Final validation: config.test.ts + assemble-release-archives.test.ts passed 30/30 normally and with --sequence.shuffle --sequence.seed=67 and =6701 (/tmp/papi-67-green.log, /tmp/papi-67-seed67.log, /tmp/papi-67-seed6701.log). version-check.test.ts + public-command.test.ts passed 116/116 (/tmp/papi-67-related.log). npm run check passed directly and again inside the unbypassed precommit hook (/tmp/papi-67-check.log, /tmp/papi-67-commit.log). No post-test source changes. Fixture catalogs only; no packaged artifact or real catalog release validation claimed. All commands ran from this Episode; focused tests ran from packages/coding-agent with npx tsx ../../node_modules/vitest/dist/cli.js --run and named files. No install or restart occurred.

This completes only the bounded runtime-identity slice. PAPI-67 remains In Progress with all ACs unchecked because native encoded metadata and exact packaged-candidate provenance/version/feed proof remain outstanding. Next slice should coordinate the native archive and all three existing validators noted above before claiming the package metadata criterion. Final source dogfood instructions still wait for review and authorized nonpublishing merge; do not activate or change Joe runtime.

Slice 2 admitted after owner acceptance of slice 1. Coordinating encoded native archive package metadata with shell installer, local-archive and installed-target/rollback checks, while keeping public executable/directory versions and stable/preview behavior. Archive stable/preview regression fails against old staging (raw public version vs encoded npm version); changing staging to piRelease.packageVersion makes all four archive tests pass. Root will record exact nonpublishing packaged CLI/version/feed provenance. No live install, activation, merge, restart, tag or release publication; source dogfood and DGX Spark remain separate.

Slice 2 progress: encoded native stable/preview archive staging and all three existing validation paths are implemented. The disposable precommit Darwin ARM64 native prototype was built with Bun 1.4.0 and public catalog 01f4d46dd5157ec73f8faf440214088237c81d59 (1209 models, 42 transport tuples, 69 MCP services). Its metadata is valid npm 0.10.0+pi.2; actual checkout launcher and extracted native CLI both report 0.10.0.2 and correctly classify isolated feeds 0.10.0.1/equal 0.10.0.2/newer 0.10.0.10, with metadata-only fetches and no settings/session writes. This is NOT final exact-commit evidence: prototype receipt records aecda187 with sourceDirty:true. Final clean-commit rebuild remains. Updated the existing compiled artifact startup assertion for separate public/npm versions; it failed under a temporary output stub returning encoded npm identity and passed normally and shuffled. Full npm check exposed one additional affected Pi fixture in scripts/check-installer.mjs (old metadata caused missing previous link); correcting that fixture without weakening checks. First native build also exposed stale source fixture catalogs overriding generated dist catalogs; documented catalog generation from the pin corrected it. Logs /tmp/papi-67-slice2-{native-prebuild,native-prebuild2,runtime-precommit,runtime-precommit2,artifact-red,artifact-green,artifact-seed67,check}.log retain both failures and corrections. No live operations or lifecycle changes.

Exact clean code candidate published: 7bc6f29f691cda22c32e283d707b2e22df641795 on JLanders/prime-agent-papi-67-episode-23a1f24a, directly verified by git ls-remote; working tree/index clean. Commit contains exact Legacy-Publication: skip line; no merge performed. Full npm run check and unbypassed precommit passed, including test policy, installer check, 31 push-guard cases and browser smoke. Native validation tests: 29 passed normal + shuffle67/6701; archive4 passed normal + shuffle67/6701; related config/version/public-command/npm-native-bridge/Pi-version suites213 passed. Installer full normal128 passed,1 existing legacy real-archive integration not run; shuffled validation still pending, not claimed complete.

Built clean Darwin ARM64 native candidate from this exact commit with Node25.6.0 and Bun1.4.0, using clean pinned catalog01f4d46dd5157ec73f8faf440214088237c81d59. Receipt sourceDirty:false; archive prime-agent-pi-0.10.0.2-darwin-arm64.tar.gz SHA256 91d5c7808cfc564bf72cc2f78f8160b8233c6c3a61440b80db402924f74bb5d9; extracted executable SHA256 e1efd5a006046094a48ff5fbccf33f3a062a27f2dbfa1d69034dd1c3e5d46f38. Retained directory /var/folders/4_/twy0wz3s1mq650wnqzn1b8rr0000gq/T/papi-67-candidate-1kd8hb0d/native, extraction /var/folders/4_/twy0wz3s1mq650wnqzn1b8rr0000gq/T/papi-67-candidate-1kd8hb0d/extracted; receipt pi-native-darwin-arm64.json and SHA256SUMS. Extracted package.json.version is valid npm0.10.0+pi.2 and piRelease matches pi-release.json (public0.10.0.2, stable, exact source/catalog/platform). Four workspace versions/lockfile stay0.9.8. Native smoke passed checksums, runtime-free --version and --help. Exact artifact startup case passed directly against this archive; other7 compiled-artifact cases were not selected. The startup regression failed when a temporary disposable preload stubbed CLI output to npm0.10.0+pi.2, then passed without it; precommit artifact startup also passed shuffle67/6701.

Actual checkout-local prime-agent.sh and exact extracted native prime-agent both report0.10.0.2. Deterministic older0.10.0.1/equal0.10.0.2/newer0.10.0.10 feeds report current0.10.0.2 and respectively no/no/yes update on BOTH entry points. Manual Node/Bun preloads replace fetch only, not runtime VERSION/comparison; exactly listing+manifest requested per feed, no installers/archives or settings/session writes. No real release contacted. Procedure/fixtures retained at /tmp/p67-final-6jemqrwu; node /tmp/p67-final-6jemqrwu/verify-runtime.mjs /Users/jlanders/worktrees/prime-agent/prime-agent-papi-67-episode-23a1f24a <new-disposable-probe-root-with-feed.cjs-and-feeds.json> /var/folders/4_/twy0wz3s1mq650wnqzn1b8rr0000gq/T/papi-67-candidate-1kd8hb0d/extracted/prime-agent. Logs /tmp/papi-67-slice2-{native-final,smoke-final,artifact-final,runtime-final,check-fixed,commit,related}.log. This is native Darwin ARM64 version/feed evidence, not full exact-bundle install/update/rollback/Docker validation, other platforms, upstream parity, source dogfood or release readiness. Release remains on hold; DGX Spark remains separate.

PAPI-67 implementation candidate complete; this final evidence supersedes earlier pending/slice-only statements, not their failure history. Full installer suite passed128/128 runnable tests both normally and shuffled seed67; the1 preexisting conditional legacy real-archive integration was not supplied. Focused changed stable/preview install-offline-rollback-stable-update cases passed2/2 with seed6701 (other127 not selected), no retries. Shell tests use synthetic executable fixtures, not the exact native artifact. Full logs /tmp/papi-67-slice2-shell-{red,green,shuffle67,shuffle6701,check-installer}.log. Other modified suites/archive checks and required full check/precommit passed as recorded above. Final code remains exactly 7bc6f29f691cda22c32e283d707b2e22df641795, pushed and clean; tests after commit made no source changes. The single tested native candidate and its receipt remain the clean-source artifact recorded above.

Acceptance evidence: AC1 verified actual checkout-local launcher AND exact clean Darwin ARM64 native executable report public0.10.0.2. AC2 verified both actual entry points classify isolated older0.10.0.1/equal0.10.0.2/newer0.10.0.10 as no/no/yes update, current0.10.0.2, only listing+manifest requests, no install/restart/settings/session writes (/tmp/papi-67-slice2-runtime-final.log). AC3 verified staged package.version0.10.0+pi.2 is npm-valid, staged public identity0.10.0.2, workspace4/lockfile stay0.9.8; stable/preview local archive and installed-target/rollback checks accept encoded metadata and retain public probes/paths, including legacy downstream rollback. Tests use numeric Pi comparison, not npm build-metadata precedence. All3 criteria checked; lifecycle remains In Progress for owner review.

Reproduce the exact native build without publication from clean code 7bc6f29f691cda22c32e283d707b2e22df641795: use Node25.6.0 and BUN_BINARY pointing to Bun1.4.0; clean catalog checkout01f4d46dd5157ec73f8faf440214088237c81d59; run npm run catalog:assets -- --catalog-dir "$CATALOG", then BUN_BINARY="$BUN_BINARY" node_modules/.bin/tsx scripts/build-pi-native-archive.mjs darwin-arm64 "$CATALOG" "$NEW_OUTPUT_DIR" 0.10.0.2, then bash scripts/smoke-pi-native-archive.sh "$NEW_OUTPUT_DIR" darwin-arm64. Archive/executable hashes for the retained tested bytes are 91d5c7808cfc564bf72cc2f78f8160b8233c6c3a61440b80db402924f74bb5d9 / e1efd5a006046094a48ff5fbccf33f3a062a27f2dbfa1d69034dd1c3e5d46f38. A rebuild can have different archive bytes; do not substitute it for this tested receipt without rerunning probes.

Exact post-review SOURCE DOGFOOD instructions (NOT EXECUTED): only after Joe authorizes the nonpublishing fast-forward of canonical main to reviewed commit 7bc6f29f691cda22c32e283d707b2e22df641795, use his clean source checkout /Users/jlanders/code/prime-agent, not this Episode: cd /Users/jlanders/code/prime-agent; git status --short (stop if dirty); git fetch origin main; git merge --ff-only 7bc6f29f691cda22c32e283d707b2e22df641795; test "$(git rev-parse HEAD)" = "7bc6f29f691cda22c32e283d707b2e22df641795"; ./prime-agent.sh --version (expect0.10.0.2); ./prime-agent.sh update --check (expect Current:0.10.0.2 and report actual channel/feed). If reviewed source differs, revalidate that source and do not claim these artifact bytes cover it. The reviewed head commit contains Legacy-Publication: skip; retain that exact head for an authorized nonpublishing main push. These instructions do not install/restart or authorize a merge, service change or release.

Remaining boundaries/gaps: Joe source dogfood still deferred, release on hold until confirmed. Exact native artifact validation covers Darwin ARM64 version/help/feed only, not a new exact-bundle full native lifecycle/Docker release qualification, other7 native targets, real GitHub discovery, or broad compiled-artifact/Python/API compatibility. Existing metadata/install/update/rollback regressions are fixtures and do not qualify a release. DGX Spark testing stays separate. No merge, live install/activation/restart, tag, release publication, ownership mutation, lifecycle change or cleanup performed.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Completed PAPI-67 implementation candidate 7bc6f29f691cda22c32e283d707b2e22df641795. Source and exact clean native Darwin ARM64 candidate report public0.10.0.2 and correctly compare deterministic older/equal/newer feeds; staged npm metadata is0.10.0+pi.2 while workspace/lock remain0.9.8. Coordinated native archive, local-archive updater, installed-target/rollback and shell metadata validation; preserved public identity and legacy rollback. Full npm check and normal hooks passed. Installer128passed normally and shuffle67; focused stable/preview2passed seed6701; native/config29 and archive4passed normal+both seeds; related213passed; exact native smoke/artifact startup passed. Archive SHA256 91d5c7808cfc564bf72cc2f78f8160b8233c6c3a61440b80db402924f74bb5d9, executable e1efd5a006046094a48ff5fbccf33f3a062a27f2dbfa1d69034dd1c3e5d46f38; exact source and catalog provenance in notes. All3 ACs checked, status intentionally In Progress pending owner review. Source dogfood instructions are recorded but not executed; no merge/activation/restart/release. Darwin ARM64 version/feed proof is not full release qualification; other targets, source dogfood and DGX Spark remain separate.
<!-- SECTION:FINAL_SUMMARY:END -->
