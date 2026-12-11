---
id: PAPI-319
title: Allow 15 seconds for daemon greetings
status: Done
assignee: []
created_date: '2026-12-11T18:20:00Z'
updated_date: '2026-12-11T19:48:00Z'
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
modified_files:
  - packages/coding-agent/.changes/papi-319-daemon-greetings.md
  - packages/coding-agent/src/cli/daemon-launch.ts
  - packages/coding-agent/src/cli/daemon-ps.ts
  - packages/coding-agent/src/modes/agent-connection/daemon-agent-connection.ts
  - packages/coding-agent/src/modes/daemon/daemon-client.ts
  - packages/coding-agent/src/modes/daemon/daemon-routed-client.ts
  - packages/coding-agent/src/modes/daemon/daemon-worker-client.ts
  - packages/coding-agent/src/package-manager-cli.ts
  - packages/coding-agent/test/daemon-client.test.ts
  - packages/coding-agent/test/daemon-launch.test.ts
  - packages/coding-agent/test/daemon-ps.test.ts
  - packages/coding-agent/test/package-self-update-daemon.test.ts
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
- [x] #1 Native public, worker, routed, discovery and reconnect paths accept a valid hello after 3 seconds and before the 15-second deadline. Discovery uses that hello for identity and does not classify a delayed valid daemon as stale. Connect, greeting and request remain distinct and bounded; no mutation is replayed or duplicated.
- [x] #2 Exercise valid split frames, missing or invalid greetings, and early close with isolated owned sockets and synthetic protocol data. Prove the old deadline fails the same delayed-valid case. Verify a real macOS packaged Bun candidate offline with monotonic timing, exact build identity, and faux inputs only.
- [x] #3 Record released-source mapping and exact test evidence, plus the installed Claw deadline, canonical source or exact source-resolution blocker, and separate disposition. No installed Claw coverage or incident causation claim without independent proof.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. At the reviewed source base, map the shipped v0.10.0 greeting behavior to the public native client, direct-worker client, routed client, discovery and reconnect callers. Apply the smallest native change that gives applicable greetings a 15-second deadline; preserve distinct connect and request budgets, explicit bounds that do not truncate this greeting window, wire compatibility and existing replay eligibility. Discovery uses the first valid greeting for metadata and distinguishes a reachable socket without a valid greeting. Add one user-facing changelog bullet.
2. Extend the existing daemon client, routed, discovery and reconnect suites at their real boundaries. Use controlled time and explicit barriers to prove a complete valid greeting after 3 seconds and before 15, valid split frames, bounded missing/invalid greetings and prompt close. Check no RPC before valid hello and no duplicate or replay of a synthetic mutation. Run the same delayed-valid fixture with the old deadline for RED and restore exact candidate bytes; run touched and nearby suites directly, timer/order seeds 17 and 83, policy and full check. Preserve first unexpected failure with exact inputs and output.
3. In the single approved direct checkout, use frozen offline deps and the verified cached Bun 1.4.0 arm64 executable to compile, sign and package a disposable real macOS candidate using repository build/assembly code. Fixture catalog assets are for this pack smoke only. With private environment and a uniquely owned Unix socket, schedule the faux delayed greeting from socket acceptance and record monotonic timing, transmitted frames, outcome, binary/archive hashes and source identity. No shared daemon, activation or release qualification.
4. Record the released-source and PAPI-1 mapping, test evidence, and separate Prime Claw disposition. The tracked Prime Claw plugin asset and installed copy both have a short greeting path, but their bytes differ. Verify installed provenance where possible and report a separate scoped canonical change or blocker; no edit of the other repository or user-global copy in this task. No incident causation claim.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
First stable upstream v0.10.0: shipped source contains the 15-second greeting policy from 4b56c3d347e2799013493b0f8e2efc29c6d42bae via squash 39bc99a91d102c46474c090fdc7ae7cd5037ffcf. This records the omitted applicable fix in PAPI-1 context, not the completion of that inventory. The final update regression reproduced the old 2-second timeout; after exact restore the real client accepted the delayed greeting, sent one preparation request and its matching one-way acknowledgment, and did not shut down the daemon. Delayed discovery retained current identity and raw reconnect sent one pending read only after hello. Durable prompt and create-ack tests preserve existing replay behavior; this does not prove server-side exactly-once execution. Candidate evidence SHA-256 00c00894a8014e39d29625d3c0a12a57e1515c18b4f3610bbf3af15a847d7902; signed macOS smoke archive SHA-256 04861433666055e4f9422fb3694a35aa18fe2d8ccb7f3bd4fd64b7da89970606.

Separate Prime Claw disposition: freshly inspected canonical HEAD 2c102e09c81129822c9d1e8de34832e82b3158f2 (asset SHA-256 624a48cd8ee5ba00582543c61d82a18f7d1285b9a3625cb9c1637555f964835c, unchanged from the initial 42dc8de02ea91d4e132ccceb14924eba30a5ae41 assessment) and the installed file both retain 3 seconds. Installed file bytes match historical fa2bc6ddf697034e7573452162e6c2d085f572c2, not necessarily the installed generation or running process. PAPI-319 does not authorize Prime Claw implementation or establish another owner's current authorization; neither copy was edited by PAPI-319.

Subsequent cross-project report from Claw Manager via Prime Agent Pi Manager: PRIMECLAW-82 was implemented, reviewed, merged, pushed, marked Done and cleaned up separately. Reported code commit bb02c2d4f756d667f5ca8089a16ba8d2d3d3b151 and closure main b9f2fc48b8f678761ec175bcd9ded7e21bedb0f9. The source Episode client now uses a 15-second greeting while retaining 3-second connect and 30-second request budgets. This is the other manager's report, not independent Pi verification. The installed user-global plugin was NOT refreshed; no restart or running activation occurred. This supersedes the earlier canonical-source snapshot as a current disposition, not its historical evidence. PAPI-319 and a Pi release do not fix or prove the installed Claw runtime.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Raised the native daemon greeting deadline to 15 seconds for public, direct-worker, routed, discovery, reconnect and applicable update-predecessor paths. Discovery now reports identity from the greeting it waited for. Connect, request, successor and command replay policies remain separate. Published on main at 8553b16cb67df406e4989735e5b314bcdbf63b7e. The old greeting limits rejected delayed valid greetings in regression tests. The revised code passed 169 tests directly and 169 on each of seeds 17 and 83, plus test policy and the full repository check. A signed local macOS arm64 Bun package from the exact reviewed candidate bytes accepted a greeting at 3.603 seconds, sent no bytes before it, then sent one list request and exited successfully. This was an offline smoke test, not a released or post-commit build. The separate Prime Claw source correction was reported landed as PRIMECLAW-82; the installed plugin was not refreshed or activated, so no installed runtime fix is claimed. No incident root cause or release qualification is claimed.
<!-- SECTION:FINAL_SUMMARY:END -->
