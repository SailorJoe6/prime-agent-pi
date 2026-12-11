---
id: PAPI-319
title: Allow 15 seconds for daemon greetings
status: In Progress
assignee: []
created_date: '2026-12-11T18:20:00Z'
updated_date: '2026-12-11T18:28:00Z'
labels: []
milestone: m-0
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.0
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/v0.10.0/crates/pa-cli/src/daemon_client.rs#L19-L23
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/39bc99a91d102c46474c090fdc7ae7cd5037ffcf
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/4b56c3d347e2799013493b0f8e2efc29c6d42bae
  - PAPI-1
documentation:
  - docs/product-contract.md
priority: high
type: bug
ordinal: 319000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Joe directed this immediate correction through the Prime Agent Pi Manager for inclusion in the next qualified release. First stable upstream v0.10.0 (m-0, 2026-10-09): released CLI/TUI/direct-worker source allows a valid daemon greeting for 15 seconds. The original change 4b56c3d347e2799013493b0f8e2efc29c6d42bae was carried by squash 39bc99a91d102c46474c090fdc7ae7cd5037ffcf; released behavior, not ancestry of the original commit, establishes the mapping. Published Pi 0.10.2.5 and current native callers retain a shorter greeting limit. Record this omitted applicable fix and its evidence against the PAPI-1 inventory context without closing PAPI-1 or claiming the historical inventory is complete.

Align native public CLI/TUI, worker, routed, discovery and reconnect greetings without changing connect or request policy, wire formats, or mutation replay rules. Assess the separately installed Prime Claw transport and its canonical source explicitly; native changes do not fix the installed Claw copy. No user-global editing, shared-daemon restart, assignment replay, version bump, activation or publication of a release in this task. This corrects an upstream deadline parity gap, not a Pi-only fourth-component fix or a causal fix for the December 11 incident. Full v0.10.3 release gates still apply.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Native public, worker, routed, discovery and reconnect paths accept a valid hello after 3 seconds and before the 15-second deadline. Discovery uses that hello for identity and does not classify a delayed valid daemon as stale. Connect, greeting and request remain distinct and bounded; no mutation is replayed or duplicated.
- [ ] #2 Exercise valid split frames, missing or invalid greetings, and early close with isolated owned sockets and synthetic protocol data. Prove the old deadline fails the same delayed-valid case. Verify a real macOS packaged Bun candidate offline with monotonic timing, exact build identity, and faux inputs only.
- [ ] #3 Record released-source mapping and exact test evidence, plus the installed Claw deadline, canonical source or exact source-resolution blocker, and separate disposition. No installed Claw coverage or incident causation claim without independent proof.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. At the reviewed source base, map the shipped v0.10.0 greeting behavior to the public native client, direct-worker client, routed client, discovery and reconnect callers. Apply the smallest native change that gives applicable greetings a 15-second deadline; preserve distinct connect and request budgets, explicit bounds that do not truncate this greeting window, wire compatibility and existing replay eligibility. Discovery uses the first valid greeting for metadata and distinguishes a reachable socket without a valid greeting. Add one user-facing changelog bullet.
2. Extend the existing daemon client, routed, discovery and reconnect suites at their real boundaries. Use controlled time and explicit barriers to prove a complete valid greeting after 3 seconds and before 15, valid split frames, bounded missing/invalid greetings and prompt close. Check no RPC before valid hello and no duplicate or replay of a synthetic mutation. Run the same delayed-valid fixture with the old deadline for RED and restore exact candidate bytes; run touched and nearby suites directly, timer/order seeds 17 and 83, policy and full check. Preserve first unexpected failure with exact inputs and output.
3. In the single approved direct checkout, use frozen offline deps and the verified cached Bun 1.4.0 arm64 executable to compile, sign and package a disposable real macOS candidate using repository build/assembly code. Fixture catalog assets are for this pack smoke only. With private environment and a uniquely owned Unix socket, schedule the faux delayed greeting from socket acceptance and record monotonic timing, transmitted frames, outcome, binary/archive hashes and source identity. No shared daemon, activation or release qualification.
4. Record the released-source and PAPI-1 mapping, test evidence, and separate Prime Claw disposition. The tracked Prime Claw plugin asset and installed copy both have a short greeting path, but their bytes differ. Verify installed provenance where possible and report a separate scoped canonical change or blocker; no edit of the other repository or user-global copy in this task. No incident causation claim.
<!-- SECTION:PLAN:END -->
