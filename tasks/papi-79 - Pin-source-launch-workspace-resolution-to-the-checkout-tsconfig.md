---
id: PAPI-79
title: Pin source-launch workspace resolution to the checkout tsconfig
status: In Progress
assignee: []
created_date: '2026-12-06T23:07:00Z'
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
- [ ] #1 Source launches resolve checkout source aliases from an external cwd with the inherited TSX override absent or different, preserving caller cwd through direct and symlink invocation.
- [ ] #2 The focused process regression fails when the production --tsconfig pin is removed; existing version and --dist behavior remain intact.
- [ ] #3 Required checks and independent review pass for the exact isolated candidate; main merge and host activation remain separate decisions.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Pin one source-only launcher argument; add direct/symlink external-cwd stale-dist process regression in the existing suite; run RED control, focused/shuffled tests, normal checks and independent exact-candidate review in an isolated worktree. No primary activation.
<!-- SECTION:PLAN:END -->
