---
id: PAPI-322
title: Make cold Intel Python smoke-wheel preparation fit its existing CI deadline
status: In Design
assignee: []
created_date: '2026-12-18T14:36:00Z'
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
