---
id: PAPI-319
title: Allow 15 seconds for daemon greetings
status: In Design
assignee: []
created_date: '2026-12-11T18:20:00Z'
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
