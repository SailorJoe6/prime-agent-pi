---
id: PAPI-70
title: Prevent file truncation when restoring saved Python handles
status: Done
assignee: []
created_date: '2026-12-06T16:57:00Z'
updated_date: '2026-12-07T01:31:00Z'
labels: []
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/pull/3749
documentation:
  - docs/product-contract.md
priority: high
type: bug
ordinal: 70000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
## Outcome
Prevent snapshot restore from truncating existing files when saved Python bindings contain closed write-mode file handles, including handles nested inside ordinary containers.

## Reproduced defect
At exact Prime Agent Pi v0.10.0 source 169f689b6e147b66cd84ddc911907d4c29b3ccf3, prime-agent-runtime/src/rlm/repl.py serializes and restores such handles through dill. A disposable 20-byte notes.txt becomes empty after _snapshot_state/_restore_state; restore reports success and no failed names. Bounded repair d33d0444e5889310ce6119f0073adee593af265e does not change repl.py. Reproduction used only temporary files, dill0.4.1 and the project runtime. Retained evidence: /tmp/papi-1-released-fix-audit-20261205/file-restore-reproduction.json and reproduce-file-restore.py.

Upstream #3749 first ships in v0.10.2. That later release date is provenance, not a claim that v0.10.2 feature parity gates v0.10.0. This is independently proven local data loss in the v0.10.0 candidate.

## Scope and constraints
Use the smallest justified snapshot/restore protection that preserves file bytes and does not reacquire unsafe writable handles while loading saved state. Preserve existing supported session/snapshot semantics and report unsupported bindings truthfully. Do not mechanically port Rust or weaken normal restore diagnostics. Read full affected source and existing regression suite before implementation. Prove regression red without protection using only disposable files; run modified tests directly and required checks. Keep public v0.9.8 TypeScript extensibility, Orca, Prime Claw, Python-first and state compatibility per docs/product-contract.md. No real credentials, provider calls or user sessions in tests. No install, activation, restart or release publication. Release inclusion is coordinated separately under PAPI-68; this task does not authorize changing its release pin or identity.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A deterministic temp-only regression reproduces file truncation without the fix and proves direct and nested closed write-mode handles cannot truncate existing bytes during normal snapshot restore.
- [x] #2 Restore preserves safe bindings and reports any rejected/unsupported bindings accurately; tests cover ordinary snapshot roundtrip and failed restore behavior without weakening production safety.
- [x] #3 Modified focused tests and required repository checks pass; exact source, failed-before and passing-after evidence and compatibility limits are recorded.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Current disposition: upstream v0.10.2 work, separate from the PAPI-80/0.10.1 release repair.
1. Reuse the existing PAPI-70 owner and checkout. Current-main base is cf7b33883bc0e600da6ee5f9fa68ff6b5ce6f1f0; retain historical 33fe25948315baf8b238be48d6886f73fc078844 and old d507/e764 evidence as history, not current qualification. No new worker or wholesale combined cherry-pick.
2. Reuse the inherited PAPI-72 restore reader. Add only the minimum refusal of writable w/a/x/+ modes or dill.FILE_FMODE before open/delegation. Preserve safe named read-only/PathLike, public references, protocol/process guards and SIGINT transaction behavior. Trusted dill is not a sandbox.
3. Prove direct/nested closed-handle and FILE_FMODE data loss using disposable files on current base, demonstrate changed-production sensitivity and exact restoration, then run the modified existing module, focused shuffled resource/SIGINT suites and normal repository checks.
4. Independently review the exact candidate, publish only its owned branch by ordinary non-force push and record exact code/provider provenance separately. Candidate 31e8c95123e7343ae4ad3197e94960a136a8a6d0 on fix/papi-70-current-main has completed this bounded work.
5. Keep Ready for Merge distinct from merge/Done. Main merge, any later integration tuple, release inclusion/identity, installation, activation or restart need separate parent/operator authority. No 0.10.1 backport.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Current-main candidate evidence (2026-12-07): code 31e8c95123e7343ae4ad3197e94960a136a8a6d0, parent/base cf7b33883bc0e600da6ee5f9fa68ff6b5ce6f1f0. Production delta is exactly 2 lines in the inherited PAPI-72 file reconstructor; existing test_repl.py gains 2 methods/73 lines and one coding-agent fragment. Historical fix/papi-70-file-restore=e76443eddb7f3bddbbe82616339c362e2a2ce323 and d50736a81e2eb969b69a1883af53841f14c178c8 preserved.
Fresh temp-only base regression fails 11 cases; removing the new guard fails the same 11; exact production bytes restored(SHA25686cc643e301e2f88e24664c690f75047ba2f1ce1cf589c003ca5881b0365fd80). Focused 15 and full modified module 136 pass. Resource/file/cleanup/consistency/SIGINT subsets pass 31 cases each at seeds17,41,103. Full npm run check(926files), standalone test-policy, diffcheck and normal commit hook pass. Existing checkout-native CPython3.11.11/dill0.4.1 and dependencies used without install/sync/update. These are current source tests, not all-platform/native-release qualification.
Evidence: /tmp/papi-70-current-main-evidence/REPORT.md, candidate.patch, red-cf7.txt, guard-revert-sensitivity-red.txt, focused-green.txt, suite-green.txt, shuffle-green.txt, check.txt, policy.txt.
Independent read-only review used actual openai-codex/gpt-6.2-astra/high and found no material defect after tracing normal/repair restore supported paths; inspected, not reran, test logs. Report: /Users/jlanders/.prime/agent/session-artifacts/01a1a8ec-0e89-71b6-881f-3f64f527cca8/papi70-current-main/independent-review-31e8c951.md. Nonblocking wording: readonly FILE_FMODE is rejected for write-on-restore although diagnostic calls handle writable; no additional guard needed.
One authorized ordinary non-force branch push succeeded, destination initially absent, no retry. Direct candidate ref 31e8c95123e7343ae4ad3197e94960a136a8a6d0 and direct main cf7b33883bc0e600da6ee5f9fa68ff6b5ce6f1f0 verified; owned branch/worktree clean. Push/hook: /tmp/papi-70-current-main-evidence/authorized-normal-push.txt; full pre/post refs: authorized-push-ref-proof.txt. No main merge, task Done, host daemon/service action, release publication, runtime activation or PAPI-80/0.10.1 candidate change.

Merged and verified on 2026-12-07: approved ordinary fast-forward of primary main cf7b33883bc0e600da6ee5f9fa68ff6b5ce6f1f0 to exact reviewed/published candidate 31e8c95123e7343ae4ad3197e94960a136a8a6d0, followed by one ordinary non-force main push. Primary local HEAD, origin/main and direct remote main/candidate refs all matched 31e8c95123e7343ae4ad3197e94960a136a8a6d0; primary and owned code worktrees were clean. Published Ready ticket blob 4768388ff66c46af20546e0e1c002f37411f9caa was verified at current native revision 10267b433b2ba5499024fa7303edf6b0ad45665b without mutating/syncing task state during the main-only window. Main proof: /Users/jlanders/.prime/agent/session-artifacts/01a1a8ec-0e89-71b6-881f-3f64f527cca8/papi70-current-main/actual-main-fast-forward-proof.txt. Historical e764 ref and d507 ancestry preserved. No 0.10.1 backport, release, runtime activation, restart or branch removal. Native terminal update uses its own separately granted ticket-only window.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Done: exact reviewed candidate 31e8c95123e7343ae4ad3197e94960a136a8a6d0 was fast-forwarded from cf7b33883bc0e600da6ee5f9fa68ff6b5ce6f1f0 to canonical main and ordinarily pushed; local/upstream/direct refs and clean primary/owned worktrees verified. Minimum writable-mode/FILE_FMODE refusal, current red/sensitivity/136-module/31 x 3 focused proof, required checks and independent Astra-high review are recorded above. Safe restoration, inherited PAPI-72 guards and real SIGINT paths preserved. Upstream v0.10.2 source disposition only; no 0.10.1 backport or release/runtime/install/restart change.
<!-- SECTION:FINAL_SUMMARY:END -->
