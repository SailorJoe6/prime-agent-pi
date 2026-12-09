---
id: PAPI-230
title: Qualify and release Prime Agent Pi 0.10.2.5
status: In Progress
assignee: []
created_date: '2026-12-09T04:06:00Z'
updated_date: '2026-12-09T04:30:00Z'
labels: []
dependencies: []
references:
  - https://github.com/SailorJoe6/prime-agent-pi/releases/tag/pi-v0.10.1
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/commit/05dde4284efe809ce6f90f1853debd0cc13d67d2
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/ea9d9602ec0938d9e454e8963107cd85af1565c6
documentation:
  - docs/product-contract.md
  - docs/pi-release-engineering.md
  - docs/pi-only-fixes.md
type: task
ordinal: 230000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Qualify and publish Prime Agent Pi stable 0.10.2.5 under Joe’s explicit drive-to-completion direction, after verified publication of 0.10.1 (GitHub release 474661104, source e64c50608e3e5c51d23cfc40c5acab46071e4147). Follow docs/product-contract.md; this is finite release work, not a new parity audit or an ongoing-policy epic.

Accepted bounded 0.10.2 parity source: 05dde4284efe809ce6f90f1853debd0cc13d67d2 (tree 19894bab3501e923ef13f4c9c2957b5242d199fe). Released upstream target: ea9d9602ec0938d9e454e8963107cd85af1565c6. Source handoff includes PAPI-23, PAPI-39, PAPI-45, PAPI-47, PAPI-54, PAPI-55, PAPI-58, PAPI-64 and separately tracked preceding PAPI-70. Their accepted native task evidence remains source evidence, not qualification of new release bytes.

Prepare a release branch from that accepted source and preserve the published 0.10.1 repairs. Keep later main work, including 0.10.3 features, out of this release; do not wait for 0.10.3 parity. Bind the actual merged/bumped release commit, public 0.10.2.5 and internal package 0.10.2+pi.5 identity, eight native artifacts and pinned catalog honestly. Existing workspace npm versions remain 0.9.8. Reuse unchanged evidence where valid and run the minimum real combined-path checks, exact-source automated/native builds and packaged install/update/rollback/compatibility checks needed for the five agreed stable checks. Preserve failed attempts and stated environment limits rather than weakening assertions or inventing named-receipt gates.

Publish immutable pi-v0.10.2.5 using the operator-authorized manual Pi GitHub Releases route when qualified. Verify exact tag/source, all published bytes/digests and actual stable discovery. Preserve older releases as rollback targets. No force/history rewrite, later-main contamination, provider switch, live provider tokens, ordinary HOME activation/restart, foreign cleanup, or changes to unrelated task holds. Reuse the same Builder and existing worktree; Root independently oversees evidence and routine findings.

Joe clarified that the fourth public-version component is the Pi revision counter, not a fixed postfix. His two identified Pi-only production fix categories advance the accepted historical counter from 3 to 5. Both categories were first published in immutable pi-v0.10.1 and are carried forward, not newly added again, in 0.10.2.5. Fixture-only test repairs do not automatically add product-fix increments. The baseline counter 3 is accepted lineage, not evidence of three verified historical fix entries. Published pi-v0.10.1 remains immutable: do not rename, retag, or replace its assets. Current source metadata, CI inputs, manifests, notes, discovery and lifecycle labels must agree on public 0.10.2.5, tag pi-v0.10.2.5 and package 0.10.2+pi.5; workspace npm versions remain 0.9.8.

Within this finite release, author docs/pi-only-fixes.md as the central downstream product-fix ledger and link it from release engineering. Separate verified Pi-only product fixes from selected upstream parity, test/environment repairs and unresolved historical classifications. Give stable entries their user-visible behavior, source/evidence, first publication, current carry-forward status and honest revision mapping. Do not invent a complete historical count or classify selected upstream v0.10.0 corrections as Pi-only. Public release notes must separate Upstream parity and Pi-only fixes, distinguish newly added from carried forward, and bind the exact source/CI and ledger. Review concrete notes for accuracy before publication; this does not create an extra operator gate or authorize silent historical body changes.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The release source contains accepted 0.10.2 parity and published 0.10.1 repairs, excludes later-main features, and records exact released-upstream/source/catalog provenance.
- [ ] #2 All five agreed bounded stable checks pass for the actual candidate and its eight native packages, with unchanged-evidence mappings, failures and coverage limits preserved.
- [ ] #3 Immutable pi-v0.10.2.5 is published with exact qualified archives, installer, manifest, checksums and truthful notes separating upstream parity from Pi-only product fixes and linking the central provenance/carry-forward ledger; public tag/source/digests/stable discovery are verified without local activation.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Bind the accepted parity handoff, published 0.10.1 baseline and fresh native task/release inventory. Prepare the smallest combined release branch; resolve the serving-model semantic-wrapper overlap without dropping accepted cancellation/factory behavior.
2. Set public/source identity to 0.10.2.5 and native package encoding to 0.10.2+pi.5 while retaining workspace 0.9.8. Run combined affected tests and required policy/check commands, obtain independent review, commit with ordinary hooks and push without force.
3. Run one exact-source CI with all eight native targets and a pinned catalog. Verify receipts, archives, executables, installer, manifest and checksums. Exercise packaged upgrade from published 0.10.1, rollback and relevant integration behaviors in isolated owned fixtures; reuse prior unchanged evidence with explicit bindings and limits.
4. Maintain the central Pi-only product-fix ledger with verified provenance and explicit unresolved classifications. Assemble concrete public notes split into Upstream parity and Pi-only fixes, with new-versus-carried-forward status and exact source/CI/ledger links, plus qualification evidence, resolve actual failures without ceremony, and publish the exact qualified immutable release. Verify public inventory, asset identities and stable discovery without local activation; record completion and hand back to Root.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Published 0.10.1 remains immutable at exact e64c50608, GitHub release 474661104. The current target is public 0.10.2.3/internal 0.10.2+pi.3 following Joe’s explicit postfix correction. Same Builder and worktree now carry accepted 05dde4284 plus published e64c50608 in an uncommitted release merge. Root independently accepted the sole constructor-conflict resolution SHA256 80961497e9f8bf10882bfa7da442585f50d2bb37282eb4de2e9bd992cecdf4da; the other three auto-merge deltas were reviewed. Before the postfix correction, full npm run check passed against TEST_POLICY_BASE=5da45cc21aa726eed8d2279cf4b9adeb80569ae8 (operation 8005). The initial eight-suite combined run (operation 12196) exited 1 after 269.64 seconds. Preserve its actual failures and successes; do not launch shuffle runs or unchanged retries. Triage the concrete failures before a new candidate commit/CI. No source freeze, new exact CI or qualification claim exists yet. Metadata correction and failed-run triage are current work.

Latest Joe correction supersedes the earlier fixed-.3 interpretation: target public0.10.2.5/tagpi-v0.10.2.5/internal0.10.2+pi.5, workspace0.9.8. The two Pi-only product categories drive counter3→5; fixture repairs are not additional product increments. Published0.10.1/tag/assets remain immutable. Earlier.3 receipt labels remain historical, never relabelled.

Failure-driven compaction fixtures now pass whole56 (75454). Both meaningful production negative controls executed with exact source restoration (85044): removing reserve ceiling fails only100% case on missing threshold event while50/95 pass and usage bounds hold; removing real prompt waitForSessionInputIdle fails promptFinished false assertion after actual threshold event. Root independently reviewed/accepted actual logs/restoration. Restored combined compaction56+semantic51 ordering seeds17/83 both107PASS (95472/12090); all12196/24887/45492/59749 failures retained. Required current check95469 passed, with one style info subsequently fixed and targeted Biome clean; normal final hooks remain required. Source readers are settled, owned identity/docs/branch corrected to.5 before any candidate freeze/CI. Ledger and concrete release notes are now finite PAPI230 scope. No new candidate commit/CI or release qualification exists yet.
<!-- SECTION:NOTES:END -->
