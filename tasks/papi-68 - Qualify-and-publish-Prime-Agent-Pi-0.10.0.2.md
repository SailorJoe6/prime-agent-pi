---
id: PAPI-68
title: Qualify and publish Prime Agent Pi 0.10.0.2
status: In Progress
assignee: []
created_date: '2026-12-05T18:48:00Z'
updated_date: '2026-12-05T19:31:00Z'
labels: []
dependencies: []
documentation:
  - docs/product-contract.md
  - docs/pi-release-engineering.md
type: task
ordinal: 68000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Qualify and publish Prime Agent Pi stable 0.10.0.2 (npm encoding 0.10.0+pi.2) after Joe’s source dogfood confirmation and explicit release direction. Starting approved source is merged 169f689b6e147b66cd84ddc911907d4c29b3ccf3; PAPI-67 is Done and its Episode was finalized. Preserve that upstream v0.10.0 plus two Pi-only fixes release basis; do not incorporate ongoing m-1/v0.10.1 parity. Any packaging-only source revision must be separately reviewed/merged before stable publication. Reuse PAPI-61/PAPI-67 evidence as context, not qualification of different artifact bytes.

Own the finite remaining five stable checks under docs/product-contract.md: required repository tests; TypeScript extensibility, Python-first, Orca and Prime Claw compatibility; exact-bundle Docker install/update/offline rollback with preserved state; bounded upstream v0.10.0 parity evidence; exact version/release notes/checksums/provenance. Obtain all eight native targets from one exact-source/pinned-catalog validation run and retain tested bytes unchanged for publication. Confirm explicit merged stable bump evidence and live release/tag collision before authorized GitHub Release publication. No npm registry release or inherited upstream/legacy publisher. Joe’s dogfood hold is lifted; this task grants no new compatibility break or local runtime restart. DGX Spark actual distribution testing follows with Joe, not unattended installation.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 All five stable checks identify the exact pinned source and tested artifacts, with environment and coverage limits recorded.
- [ ] #2 All eight native archives, installer, notes, manifest and checksums consistently identify public 0.10.0.2 and encoded npm 0.10.0+pi.2.
- [ ] #3 Stable publication uses the exact tested bytes after explicit merged-bump and collision verification; published assets and Pi discovery are verified without live install/restart.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Pin source and catalog, coordinate with parity owner, inspect stable-bump evidence and release/tag collision. Record any real merge requirement separately; keep PAPI-67 closed.
2. Run artifact-only CI on the pinned release branch; require ordinary checks plus all eight Pi target jobs at one source/catalog. Download and independently hash archives/executables, verify identity metadata and take exact-source installer bytes.
3. Exercise the exact bundles through applicable integration checks and Docker install/update/offline rollback preserving existing state. Record real environment, coverage limits and failures; repair only authorized in-scope issues and requalify changed bytes.
4. Assemble immutable notes, installer, manifest and SHA256SUMS and verify stable eligibility against all five checks. Publish authorized Pi stable only when explicit merged bump and exact tested evidence support it. Verify published assets/discovery without live activation and report the distribution for Joe’s separate Spark test.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Release work admitted after Joe dogfood confirmation; hold lifted for publication only after all stable checks. PAPI-67 stays closed; no duplicate Episode. Exact source 169f689b6e147b66cd84ddc911907d4c29b3ccf3 pinned on release/pi-0.10.0.2 and directly pushed; catalog 01f4d46dd5157ec73f8faf440214088237c81d59. Artifact-only CI workflow dispatch admitted exact head in run 47555964632, https://github.com/SailorJoe6/prime-agent-pi/actions/runs/47555964632 (in progress, not passing evidence yet). No Build Binaries dispatch or publication. Existing inherited legacy tags remain intact; pi-v0.10.0.2 tag lookup was HTTP404 and release list contained only three immutable cwd-fix tags, preliminary collision evidence only; recheck at publication. Coordinate m-1/v0.10.1 separately with pi-upstream-parity. Final source/artifacts remain subject to actual stable-bump provenance check and exact-bundle qualification. Retained release evidence root /Users/jlanders/.prime/agent/session-artifacts/01a1a8ec-0e89-71b6-881f-3f64f527cca8/pi-0.10.0.2-release. No local runtime restart, Spark install, or session recovery.

CI 47555964632 failed required runtime-python/kernel/shard3 checks; all eight Pi native jobs pass but publication remains blocked. Failed logs retained in owner session artifacts; no retry-to-green. Read-only diagnosis: PAPI-13 eager factory asyncio/Event import breaks retained boot deferral (three runtime test errors share this cause); daemon reservation test gates obsolete catalog.siblings and inserts starting worker before scope await finishes; PAPI-14 SDK in-memory fixture calls local HarnessState without local state path. Overseer authorized narrow repair scope under Joe release instruction: restore lean factory boot preserving API/registry, gate actual ledger siblings with concrete entered signal, supply explicit isolated local HarnessState path in SDK fixture. Keep all tests active, execute modified tests/checks and relevant repeated shuffle/regression proof, independent exact-candidate review before merge. Repair is isolated from main, release pin and PAPI-15; old bytes never qualify a changed source. Current .2 release identity and release branch remain unchanged pending explicit assessment of independent fourth-component repair policy; recommendation will distinguish real new boot fix from fixture-only repairs before version edits/publication. No runtime activation, Spark install or unrelated scope.

Narrow repair committed and published/directly verified as d33d0444e5889310ce6119f0073adee593af265e on repair/papi-68-qualification in /Users/jlanders/worktrees/prime-agent/pi-papi-68-qualification-repairs, base169f689b. Only factory.py product boot repair, two existing TS test fixtures, coding-agent changelog. No main/release pin or public version edit. Factory API/registry unchanged; no daemon readiness/root-ownership change. SDK fixture also pins its own local factory settings path after a full enabled run demonstrated inherited managed-session override.

Actual local macOS ARM64/Python3.11.11 results: runtime bash/repl/factory207pass normal and shuffled seeds68/169; original three regressions failed before fix. First repaired full runtime attempt4fail/40errors retained, traced to inherited host configuration, launcher corrected without source/test change. SDK full29 including real kernel tags pass direct/seeds17/83; original fixture exact two missing-local-state failures retained. First enabled full SDK run failed separate inherited-settings fixture, fixed explicit fixture path; earlier default/tag-filtered attempts skipped kernel cases and are not proof. Daemon18pass direct/seeds17/83; test-local reservation lookup mutation failed as intended and was removed. npm run check passed all stages including test-policy; no Biome changes. Full logs /Users/jlanders/.prime/agent/session-artifacts/01a1a8ec-0e89-71b6-881f-3f64f527cca8/pi-0.10.0.2-release, daemon logs /tmp/papi-68-daemon-validation.

Independent same-provider Astra high exact-candidate review PASS: /Users/jlanders/.prime/agent/session-artifacts/01a1a8ec-0e89-71b6-881f-3f64f527cca8/pi-0.10.0.2-release/expert-source-review-d33d044.md. Reviewer independently executed three real boot regressions plus public scoped factory watch/stop4/4. Owner read actual patch/report and retained failure evidence. This is source review, not packaged stable qualification or merge authority. Ordinary required CI47558335991 admitted exact d33d0444e at https://github.com/SailorJoe6/prime-agent-pi/actions/runs/47558335991 (in progress, not passing evidence yet); no Pi artifact/version inputs. Version recommendation to overseer is0.10.0.3/npm0.10.0+pi.3 for one additional independent product fix; fixture corrections do not count. Decision and Joe merge boundary pending, no version change/publication. Old169f .2 archives never qualify repaired bytes; new final source/artifact checks required.

Ordinary repaired-source CI47558335991 COMPLETED SUCCESS at exact d33d0444e5889310ce6119f0073adee593af265e: https://github.com/SailorJoe6/prime-agent-pi/actions/runs/47558335991. All required test jobs/Build-check and legacy standalone jobs passed, including final Intel no-JS-runtime smoke. Together with exact Astra source-review PASS and local direct/shuffled/negative proof, narrow source repair is ready for Joe source-merge decision. No merge/version edit is authorized by CI/review. Recommend public0.10.0.3/npm0.10.0+pi.3 for the one additional independent boot fix; fixture corrections not counted, v0.10.0 parity portion unchanged. Source remains on isolated repair branch; main/release.2 still169f689b. No new Pi artifacts were built by this ordinary dispatch. Final approved versioned source needs fresh exact-source/pinned-catalog eight-target artifacts and full stable compatibility/Docker/notes/checksum qualification. Task not Done; no publication/runtime activation/Spark installation.
<!-- SECTION:NOTES:END -->
