---
id: PAPI-79
title: Pin source-launch workspace resolution to the checkout tsconfig
status: Done
assignee: []
created_date: '2026-12-06T23:07:00Z'
updated_date: '2026-12-07T00:04:00Z'
labels:
  - pkg:coding-agent
dependencies: []
references:
  - docs/product-contract.md
  - >-
    /Users/jlanders/.prime/agent/session-artifacts/01a1a8ec-0e89-71b6-881f-3f64f527cca8/pi-0.10.0.3-release/source-launch-diagnosis/source-vs-native-diagnosis.md
priority: high
type: bug
ordinal: 79000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
## Observed defect
The source launcher does not pin its checkout tsconfig. From an external project cwd with TSX_TSCONFIG_PATH unset, workspace package resolution can use stale emitted dependencies instead of the source aliases. At primary ace8a55cf3fa2e217edc5e5517d6070d8afbb283, the real cli-main.ts plus ModelRegistry static import fails with: SyntaxError: The requested module '@earendil-works/pi-ai' does not provide an export named 'configuredMaxTokens'. The same graph passes from checkout cwd, and passes from the same external cwd with an explicit absolute root --tsconfig while preserving caller cwd. The probe never calls runCli or creates a session/provider.

## Evidence and native distinction
Root tsconfig maps pi-ai to packages/ai/src/index.ts; package exports otherwise resolve packages/ai/dist/index.js. Source exports the configuredMaxTokens Symbol; current host emitted module lacks it. Independent resolution-only checks produced source/dist/source across the same matrix. Current Builder inherits the root TSX override, which can mask the defect. Reporter cwd was another project worktree; full argv was not captured and override presence is unknown. Exact Orca environment matching is not a prerequisite to the controlled defect proof. Do not access or retry that foreign Episode.

The parity overseer reports an independent reporter verified the exact published 0.10.0.3 darwin-arm64 archive against SHA256SUMS and ran --version and model list successfully without the missing-export error. Archive SHA256: ae0443a0274f64b4ef884fb5d3efde258fd5604b7d2b45050ad75b70dd58e2d3. This is not evidence of a released-package missing-export defect or a broad all-platform health guarantee. Builder independently verified archive/executable/embedded identity but did not run the executable.

## Bounded repair
Pin --tsconfig "$SCRIPT_DIR/tsconfig.json" on the source-only TSX invocation. Preserve caller cwd, direct/symlink behavior and --dist behavior. Add process-boundary coverage to the existing source-launcher suite using a disposable checkout with source aliases and deliberately stale emitted dependency; prove the test fails with the pin removed. Review one isolated branch before any main merge.

## Authority and exclusions
Isolated branch/worktree implementation, focused regression, normal checks/policy and independent review are authorized. Main merge requires the usual exact-candidate review decision. No primary shared source/dist writes, dependency rebuild, npm ci, launcher repoint, install, daemon restart, runtime activation, OBT action or release audit is authorized. Refreshing AI dist is a separate shared-host change and does not fix cwd-dependent resolution. Follow docs/product-contract.md.

Detailed existing source probe commands/logs: /Users/jlanders/.prime/agent/session-artifacts/01a1a8ec-0e89-71b6-881f-3f64f527cca8/pi-0.10.0.3-release/source-launch-diagnosis/source-vs-native-diagnosis.md
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Source launches resolve checkout source aliases from an external cwd with the inherited TSX override absent or different, preserving caller cwd through direct and symlink invocation.
- [x] #2 The focused process regression fails when the production --tsconfig pin is removed; existing version and --dist behavior remain intact.
- [x] #3 Required checks and independent review pass for the exact isolated candidate; main merge and host activation remain separate decisions.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Pin one source-only launcher argument; add direct/symlink external-cwd stale-dist process regression in the existing suite; run RED control, focused/shuffled tests, normal checks and independent exact-candidate review in an isolated worktree. No primary activation.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Readiness and source integration completed. Original isolated fix 7b2029a41d1834510b4bb4213e3213d414c0f9c4 was independently reviewed. After the separately approved public-version bump, exact combined candidate 7589a5d4a02e1ca84c6763b530d95cb6b62ad5c7 (tree b35c37ed75af5d38cb19e84872ab6958ccaaee97, parents 7b2029a4 + 5da45cc2) retained byte-identical three PAPI-79 files against current main. A second independent openai-codex/gpt-6.2-astra/high review found no material defect. Root approved the exact main fast-forward 5da45cc2 -> 7589a5d4; ordinary push and clean direct main were verified. Real pushed head includes standalone Legacy-Publication: skip.

Evidence: six external-cwd direct/absolute-symlink/relative-chain process cases with absent/different TSX override failed on configuredMaxTokens when only the production pin was removed, followed by exact restoration and focused GREEN. Combined source-launcher/config/pi-release-version/version-check suites passed 80/80 direct and at shuffle seeds 17 and 83; normal check, test policy and normal hooked commit passed. Full composition logs: /tmp/p79-compose-a3ex76_9. Independent review: /Users/jlanders/.prime/agent/session-artifacts/01a1a8ec-0e89-71b6-881f-3f64f527cca8/pi-0.10.0.3-release/source-launch-diagnosis/papi79-on-bump-independent-review.md. Actual main proof: /Users/jlanders/.prime/agent/session-artifacts/01a1a8ec-0e89-71b6-881f-3f64f527cca8/pi-0.10.0.3-release/source-launch-diagnosis/papi79-actual-main-ff-proof.txt.

Only source TSX receives the absolute checkout config. Caller cwd, arguments, symlink behavior, version identity 0.10.1 and --dist behavior remain intact. This proves the controlled source defect, not the uncaptured original Orca environment. No shared dependency/dist rebuild, launcher repoint, install, runtime/daemon restart, host activation or foreign Episode action occurred. Source availability through the existing launcher link is not proof of a daemon fix. Immutable 0.10.1 package qualification source remains 5da45cc21aa726eed8d2279cf4b9adeb80569ae8/catalog39386892056a676feb7cff071807abb72cbb4e96 and excludes PAPI-79; its separate first-CI failures are not attributed to this fix.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Fixed cwd-dependent source workspace resolution with a source-only absolute tsconfig pin. Preserved caller context and --dist behavior; proved six regression RED controls and 80-test direct/shuffled GREEN. Independently reviewed and merged exact 7589a5d4 into main under separate approval. No host activation or daemon restart; PAPI-79 is excluded from the immutable 0.10.1 package candidate.
<!-- SECTION:FINAL_SUMMARY:END -->
