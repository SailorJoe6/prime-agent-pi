---
id: PAPI-322
title: Make cold Intel Python smoke-wheel preparation fit its existing CI deadline
status: In Progress
assignee: []
created_date: '2026-12-18T14:36:00Z'
updated_date: '2026-12-18T15:33:00Z'
labels: []
dependencies: []
references:
  - PAPI-61
  - PAPI-321
  - PAPI-192
  - https://github.com/SailorJoe6/prime-agent-pi/actions/runs/49963008400
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/actions/runs/49963008400/job/154002671825
  - >-
    /Users/jlanders/.prime/agent/session-artifacts/01a21997-5572-7559-be8b-c5e6e1059149/P321-CI-49963008400-DARWIN-X64-154002671825.log
  - >-
    /Users/jlanders/.prime/agent/session-artifacts/01a1a8ec-0e89-71b6-881f-3f64f527cca8/next-release-readiness/P321-c65-INTEL-WHEEL-READONLY-TRIAGE.json
documentation:
  - docs/product-contract.md
ordinal: 322000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
## Outcome and authority
Restore Intel release qualification by making cold private Python smoke-wheel preparation complete within its existing CI deadline while preserving the real extracted-application Python checks. Joe approved this separate specification and canonical planning only. Acceptance below describes future implementation evidence, not permission to implement, build, test, dispatch or rerun CI, increase timeouts, or publish a release. Follow docs/product-contract.md.

## Evidence and uncertainty
Exact c65c4f4598211ab8d0c506cc55d81eb85b68bc6a CI 49963008400 attempt 1 passed the dedicated Linux 162 cases DIRECT plus seeds 17 and 83: 486 PASS, including both PAPI-25 outcomes each time. Whole CI remained red: Darwin Intel job 154002671825 hit the eight-minute “Prepare a verified wheel for the Intel Python smoke” deadline; aggregate 154008661314 failed consequentially. No wheel completed; real extracted-application smoke was UNRUN. Empty public_version independently made Pi-only archive steps inapplicable, not failed or passed.
Read the complete canonical 55,162-byte raw log in place (SHA256 f7a2aa59ef4f12ff82388af506fafed86c23d1215c9f071c7c34d840702e3abe) and the existing 7,874-byte read-only triage (SHA256 5362b2f7c672f1bb776d013d19d74573dba2476ec2f1fb28edaa0427c9ae9d81); do not mirror either. Source script pins cryptography 50.0.2, Rust 1.98.1 and OpenSSL 3.5.9; all nine source/tool-wheel SHA checks succeeded. Setup used about 57 seconds, followed by a quiet ~259-second OpenSSL build/install bracket, not isolated CPU time. Rust release-wheel building then had about 174 seconds before cancellation, not proof of remaining duration. The real rust-objcopy/libLLVM strip-helper warnings did not stop subsequent compilation and are not a proved deadline cause. Runner load, exact underlying slowness and a successful wheel remain unproved.
The wheel is a private smoke dependency, not shipped product. scripts/prepare-intel-python-smoke.sh produces its hash and file-URI constraint; .github/workflows/standalone-binaries.yml verifies the hash before packages/coding-agent/test/compiled-artifact.test.ts passes UV_CONSTRAINT into the real extracted Python bootstrap and exercises persistent Python cells and shell execution. Keep these observable semantics, not merely an import or help/version check.

## Bounded approach and preserved behavior
Plan the smallest evidence-backed cold-path change. First assess whether the private wheel actually requires the intentional --release profile for its consumer contract. A supported cheaper profile is a proposal only if semantics remain intact, not a mandated debug build. Assess supported pinned OpenSSL static-library/header-only targets second only if evidence justifies it; do not guess argv. A cache or provenance-wheel pipeline is a larger alternative, not the default solution. No throughput or guaranteed future completion claim follows from static timing estimates.
Preserve the eight-minute preparation step, twenty-minute job and existing test deadlines; all dependency/toolchain pins, hashes, locked offline build, provenance, TLS verification, zero-retry behavior, bootstrap/security/base environment and real ABI/platform/expected wheel filename/hash/constraint checks. Preserve persistent Python-cell and shell assertions and all applicable real extracted-application checks. No test skip or weakened assertion, timeout inflation, unverified wheel, new artifact framework, dependency update, production daemon change, old-source pass retagging or P41-specific held-write requirement. A materially unsupported change needs an operator choice, not a silent scope expansion; agent-selected techniques are revisable means.
This is separate finite packaging follow-up work. PAPI-61 is Done and owns the packaging pipeline; PAPI-321 is the current fixture qualification blocker; PAPI-192 concerns interrupted shutdown resumability, not packaging. Do not reopen, broaden or mutate those tasks. No Ready/Done, code merge, tag, public release, activation, runtime/environment/profile repair or cleanup is authorized by planning.

## Proportionate implementation needs
Planning should estimate the actual expected disk, cache, build, runtime, review and CI needs and concrete risks of the minimum proposed change. Ordinary free-space checks and proportionate capacity judgment apply. Retired cumulative reservation/cap accounting is not a task gate or acceptance requirement. Planning alone does not authorize those later effects.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The selected minimum cold-path approach is justified against the actual private-wheel consumer contract, including whether --release is needed; alternatives remain means rather than new requirements.
- [ ] #2 On the final source, cold Intel CI wheel preparation completes within the unchanged eight-minute step and twenty-minute job, and the real extracted Intel application persistent Python-cell and shell smoke actually runs and passes; retain failures and coverage limits.
- [ ] #3 All pins, hashes, locked offline build, provenance/TLS/zero-retry/bootstrap/security/base environment and real ABI/platform/wheel-name/hash/constraint assertions remain intact, without skips, bypasses, unverified binaries or timeout inflation.
- [ ] #4 The final candidate receives the required implementation checks and independent review, and all applicable whole-CI qualification is actually verified before any release claim; historical c65 critical-suite passes do not qualify a different source.
- [ ] #5 Planning identifies the actual expected implementation, check, review and CI resource needs and concrete capacity risks proportionately, without treating retired cumulative reservation counters as quotas or requiring an accounting framework.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Reconfirm the chosen implementation base against c65c4f4598211ab8d0c506cc55d81eb85b68bc6a and inspect the pinned maturin 1.14.1 default/profile behavior. The helper creates an unshipped fixture wheel; its consumer checks the SHA/file-URI constraint, real extracted Python bootstrap, persistent cells and shell execution, not release optimization or benchmark throughput. Start with a helper-only change in scripts/prepare-intel-python-smoke.sh: remove --release if the supported non-release build preserves that contract, with a short comment explaining the private-fixture choice. This is a proposed technique, not a mandated debug build or a promised speedup. Do not implicitly merge PAPI-321.

2. Preserve all source/tool versions and nine download hashes, TLS verification, zero retries, isolated environment, static OpenSSL linkage, --locked --offline, target/interpreter, exact cp311-abi3-macosx_15_0_x86_64 wheel path, SHA file and absolute constraint. Leave the workflows, OpenSSL build and extracted-application assertions unchanged initially. No dependency update, unverified wheel, new cache/provenance framework or production daemon change.

3. After implementation is separately authorized, run bash -n scripts/prepare-intel-python-smoke.sh, git diff --check, npm run check and npm run check:test-policy in the implementation checkout. Use the existing real extracted-application test as the behavioral regression; do not add flag-string assertions or mock-only scaffolding. Run any genuinely modified test file directly under repository policy. Obtain focused independent source review before qualification; no unrelated documentation project is needed.

4. With separate CI authority, validate the exact final source through the existing cold macos-15-intel standalone job: fresh work directory, no restored wheel/build cache, unchanged eight-minute preparation and twenty-minute job. Require the expected ABI/platform wheel and SHA/constraint checks, then an actual passing extracted-application suite including persistent cells, artifact-python-result 42, artifact-shell-ok and shipped bootstrap/skill-path assertions. Keep the 300-second CLI/320-second test deadlines and all applicable assertions. Record actual timing and coverage; a completed wheel or import/help-only pass is insufficient. Preserve a failed attempt rather than retrying the same candidate to green.

5. If that cold path still fails, retain the result and inspect verified OpenSSL 3.5.9 supported targets before proposing a smaller static-library/header build/install; do not guess flags or increase deadlines. The old ~259-second quiet bracket is not CPU time, and the libLLVM strip-helper warning is not a proved fatal cause. Routine in-scope techniques remain revisable; a larger unsupported alternative needs Joe's choice. Verify all applicable whole-CI results for the final integration source before qualification/release claims. Existing Linux CI remains the placement for PAPI-321 process suites; do not repair local IPC as part of this task. c65's 486 passes do not qualify changed source. Keep PAPI-61 Done and PAPI-192/PAPI-321 unchanged; record later implementation evidence in PAPI-322, not new milestone credit.

Resources and boundary: planning/review need text reads and a small native task update, no downloads/builds now. Later checks should reuse normal locked tooling. Intel CI needs its ordinary checkout/npm/Bun assets, downloaded Rust/Python/tool wheels, OpenSSL/Cargo build directories and application archive: a multi-GiB runner footprint whose exact peak remains unmeasured. A non-release profile may increase debug/output size. Check actual free space and observe time/space risks proportionately; do not rebuild cumulative reservation accounting. Use the existing eight-target matrix, not a new runner fleet. Planning alone grants no implementation, runtime, test/build/CI dispatch, merge, release, activation, cleanup or Episode creation. Stop for Joe's plan review.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-12-18: Joe directly authorized safe Builder advancement via Prime-Agent-Pi Manager; Root routed one direct implementation continuation to existing Builder session 01a1a8ec-0e89-71b6-881f-3f64f527cca8, checkout /Users/jlanders/worktrees/prime-agent/papi-316-accepted-main-candidate, branch papi-321-supervisor-fixture-join, base c65c4f4598211ab8d0c506cc55d81eb85b68bc6a. This supersedes the historical create-and-plan-only hold without rewriting that history. Authorized scope: verify pinned maturin profile support, minimal private smoke-wheel profile change if the consumer contract is preserved, required checks and focused independent same-provider review, then ONE exact-final-source existing CI qualification run. Preserve all pins/hashes/TLS/offline/ABI/SHA/bootstrap/functional assertions and existing deadlines. No new implementation Episode/worktree, unrelated task change, merge, public release, runtime activation/restart or destructive cleanup. No implementation or passing validation is claimed by this status publication; all five AC remain unchecked.

Implementation checkpoint 2026-12-18: exact source 2ef2ab15245007e5527fa93064a2bd78b33c79cc (parent c65c4f4598211ab8d0c506cc55d81eb85b68bc6a, tree 47bd77147f397dd4625083369093a88a3e182ede) is normally committed and nonforce-published on the selected existing branch. Only scripts/prepare-intel-python-smoke.sh removes --release and adds a private-fixture comment; coding-agent changelog fragment added. Pinned maturin 1.14.1 official source supports the unset/default build profile; cryptography 50.0.2 official pyproject has no profile override. This source assessment is not executed Intel evidence. Workflows, OpenSSL build, all nine pinned downloads/hashes, TLS, zero-retry, static linkage, locked/offline build, target/interpreter, ABI/platform wheel path, SHA/absolute URI constraint and real bootstrap/cell/shell assertions/deadlines remain unchanged.
Bash syntax and diff checks, full npm run check (939 files/no fixes), standalone test policy and normal commit hooks passed. No test file changed or mock/flag-string scaffold added; existing real extracted-application suite remains the behavioral check. Independent read-only reviewer expert-review-papi322-profile, actual openai-codex/gpt-6.1-sol/MAX, reviewed exact candidate/task f33bf06bfbedbd247ec4629f08508a04d68aef1b and found no material source defect; no fresh tests/builds/network calls by reviewer, final reply/idle verified and ordinary child deletion complete. Cold Intel timing, debug-wheel size and actual extracted behavior remain unproved.
CI transport history: initial workflow dispatch API request under existing default JLandersZen was denied HTTP403, no run admitted. Parent selected supported command-scoped existing SailorJoe6 account; no global account switch or persistent auth/environment change, no secret emitted/stored. Fresh principal/repository role/workflow/exact-head/no-run/no-concurrency checks passed. ONE supported changed-principal workflow402840609 dispatch/no inputs returned0 and bound run50327583864 attempt1, event workflow_dispatch, exact source 2ef2ab15245007e5527fa93064a2bd78b33c79cc, actor SailorJoe6: https://github.com/SailorJoe6/prime-agent-pi/actions/runs/50327583864 . Default account remained JLandersZen. Run queued at binding, qualification PENDING, not passed. Prior c65 Intel timeout and denied403 remain recorded, no retry-to-green or pass transfer. Require actual cold Intel wheel+extracted persistent Python/shell/bootstrap/skill checks and all applicable whole-CI outcomes before completion/qualification. All five AC remain unchecked/In Progress; no PAPI-61/192/321 mutation, merge, release, activation or cleanup. Evidence remains in Builder session artifacts next-release-readiness/P322-*; Root requested to own the one existing CI watch/canonical evidence.
<!-- SECTION:NOTES:END -->
