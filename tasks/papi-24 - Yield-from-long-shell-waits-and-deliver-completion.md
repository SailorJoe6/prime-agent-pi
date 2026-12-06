---
id: PAPI-24
title: Yield from long shell waits and deliver completion
status: Ready for Merge
assignee: []
created_date: '2026-11-22T22:18:00Z'
updated_date: '2026-12-06T18:22:00Z'
labels: []
milestone: m-3
dependencies: []
references:
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/8aac8692456c00c01d4e53e60e6d3347a3506559/prime-agent-runtime/src/rlm/bash.py
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/98bf740b001b04e26c15540066bd633f785a07e8
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/6cd28f90e2391441850485c94b3ff099f579ef7a/prime-agent-runtime/src/rlm/bash.py
documentation:
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/dfba53a40c277c8341930024b014ffbdaf7e1e68/docs/upstream-feature-inventory.md#python-shell-and-durable-session-control
modified_files:
  - prime-agent-runtime/src/rlm/bash.py
  - prime-agent-runtime/src/rlm/__init__.py
  - prime-agent-runtime/test/test_repl.py
  - packages/coding-agent/src/core/kernel/repl-manager.ts
  - packages/coding-agent/src/core/prompts/rlm.ts
  - packages/coding-agent/test/repl-kernel-startup.test.ts
  - packages/coding-agent/docs/rlm.md
  - packages/coding-agent/.changes/papi-24-bounded-shell-waits.md
type: feature
ordinal: 24000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Released upstream v0.10.1 bounded ordinary shell waits and owner-session completion notification, adapted without changing Pi’s legacy await behavior. Preserve existing Python callers, result shape, cancellation, session IDs and records; negotiate optional wire features if needed. No persistent-shell dependency. The later v0.10.3 one-second and repeat-await policy is deferred; original requirement and provenance are retained in the plan and native history.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Short command yields final output.
- [x] #2 On the explicit completion-aware bounded path, a still-running ordinary command yields a running snapshot with output so far and the same live handle after the configured bound; the command continues and delivers one owner-session completion, with the final result still obtainable.
- [x] #3 Existing completion-waiting caller receives its old result through a compatible path.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Match the released v0.10.1 baseline at 8aac8692456c00c01d4e53e60e6d3347a3506559 (`prime-agent-runtime/src/rlm/bash.py`, bounded wait and snapshot). Provide an explicit compatible opt-in, preferably a keyword-only `yield_after` on ordinary `bash`: expose the 10-second baseline as the recommended bound and follow upstream positive explicit bounds capped at 300 seconds. Do not alter omitted-argument completion behavior or the existing `BashResult` contract. Use bounded waits only when completion delivery is available; otherwise wait for the final result. Do not make persistent shell identity or roster controls a prerequisite.
2. Reuse the existing Python-to-host `bash.completed` route. A bounded wait that expires returns output-so-far, running state, no exit code and the live handle; the same command continues and delivers one completion to its originating session. Short waits keep the final result and do not add duplicate notices. Preserve owned cancellation before the bound and background wait cancellation semantics. Keep existing wire/session formats unless evidence proves a change necessary; apply project negotiation requirements if a wire change is needed.
3. Prove the public behavior in the existing runtime shell/repl and coding-agent completion suites: event-controlled short and long commands, opted-out/unwired completion behavior, snapshot then final output/exit from the same invocation, cancellation, and a single owner-session completion after yielding. Prove the regressions fail with production behavior absent, then run focused affected suites with multiple shuffle seeds and repository checks using checkout-local test environments, fake providers and no shared runtime changes. Document opt-in, fallback and cancellation where Python-first callers (including the agent) discover the shell API, add the user-facing changelog fragment, and record exact evidence and limits for independent review and the v0.10.1 handoff.

Deferred v0.10.3 follow-up: upstream #3828 (`98bf740b001b04e26c15540066bd633f785a07e8`), originally AC2: “In completion-aware mode still-running command yields a live snapshot within one second, including repeat await, then final completion.” Do not implement its one-second policy, repeat-await refinement or parameter removal in this Episode. Preserve it for separate v0.10.3 native tracking. No release, activation or restart.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Execution checkpoint (2026-12-06): selected the explicit ordinary bash(cmd, yield_after=10) path. Omitted arguments keep legacy completion-waiting BashResult. Positive finite bounds cap at 300 seconds; persistent=True does not opt in. BashSnapshot is a separate result with output-so-far, exit_code=None, running=True and the same handle. The existing bash.completed/bash.consumed routes remain unchanged; the host passes local completion-handler availability to the kernel via environment, not a daemon wire change. Implementing event-controlled process tests and existing host completion coverage in this isolated checkout. No release, activation or restart.

Candidate validation (2026-12-06, macOS arm64, checkout-local uv Python 3.11.11 and npm):
- Added six process-boundary PAPI-24 tests in test_repl.py. Socket gates control command completion; intercepted asyncio deadlines control expiry without readiness sleeps. Verified output-so-far and same live handle, full final output/exit 7, exactly one bash.completed and one consumed withdrawal, short final/no notice, omitted/None/unwired fallback, 600-to-300 cap, invalid no-spawn, owned cancellation vs released wait.
- All six pass in normal focused runs and shuffled seeds 24 and 2401. Negative control disabled only the production availability predicate: snapshot regression fails (missing deadline/TimeoutError). Exact production bytes restored. Host availability regression also fails when env injection is removed, then passes restored.
- packages/coding-agent: repl-kernel-startup.test.ts passes 8/8 normal and --sequence.shuffle --sequence.seed=24 / 2401. Existing test/suite/agent-session-queue.test.ts -t "#2068" passes 2/2 and test/suite/regressions/2053-background-bash-passivation.test.ts passes 9/9 with both seeds. These use existing faux-provider harness and checkout-local runtime; no paid providers. Catalog fixture generated for these tests only, not release validation.
- npm run check passes after all edits (full Biome, test-policy, typecheck, installer, push guard, browser smoke); standalone npm run check:test-policy also passes.
- Broader runtime evidence is NOT all green: test_bash.py 59/60 pass; unchanged eager-import assertion errors. Final test_repl.py run: 128 total, 125 pass, 1 failure + 2 errors. Failures are test_import_rlm_defers_the_event_loop_stack, test_sigint_during_the_deferred_boot_stays_fatal, and PAPI-14 factory_actions expecting rlm.run but receiving factory.progress. All three reproduce in an untouched HEAD archive (567135496a9d2e57febb94a04e86f26dfbe104b5), including the factory ordering failure with PRIME_AGENT_FACTORY_SETTINGS_PATH unset. No unrelated factory fixes or tests were changed.
- Run Python suites from prime-agent-runtime using uv run --locked python -m unittest test.test_repl (or discover -s test -p test_bash.py). Clear inherited PRIME_AGENT_BASH_SHELL, PRIME_AGENT_KERNEL_OWNER_PID, PRIME_AGENT_INTERNAL_ORPHAN_PROCESS_JOURNAL and PRIME_AGENT_FACTORY_SETTINGS_PATH for standalone validation. Shuffled focused runner selects test_papi_24* and uses random.Random(seed).shuffle on unittest cases. Outputs and runner retained at /tmp/papi-24-evidence/ on this host (not release artifacts).
- Independent read-only code review found no concrete compatibility/cancellation/notice blocker. No daemon wire changes or protocol bump: only a local subprocess environment signal derived from registered host handlers. Public v0.9.8 BashResult fields/identity and default await behavior retained. Session records, cancellation and persistent shell behavior otherwise unchanged. v0.10.3 one-second/repeat-await refinement remains deferred. No release, activation, restart, merge or lifecycle status change.

AC2 correction (2026-12-06): independent owner review of candidate 695489ef83a50e4fba235896c08aeefde94c2d89 found that asyncio.to_thread(bash, ..., yield_after=10) inherits cell context but cannot register a notifier without a running event loop. The old bound guard could therefore yield a running snapshot without a completion wake. Earlier candidate claims above are historical evidence, not proof for this path. Corrected bounded awaits to require this handle's successfully registered completion notifier, in addition to host availability; otherwise await returns the original final BashResult. No new thread routing, wire feature, persistent-shell behavior or repeat-await policy.
- Extended existing test_papi_24_omitted_none_and_unwired_bounds_keep_final_result in test_repl.py with the real asyncio.to_thread construction path. It runs a socket-gated real process, rejects any yield deadline on a fallback, and checks final BashResult/output/exit 7. RED on unchanged candidate fails specifically for thread: fallback scheduled a yield deadline. GREEN after the production guard change passes. No readiness sleeps.
- All six PAPI-24 process tests pass shuffled seeds 24 and 2401, retaining wired positive snapshots/same handle/single completion, legacy/None/unwired fallback, bounds and owned/released cancellation. Commands: from prime-agent-runtime, clear PRIME_AGENT_BASH_SHELL, PRIME_AGENT_KERNEL_OWNER_PID, PRIME_AGENT_INTERNAL_ORPHAN_PROCESS_JOURNAL, PRIME_AGENT_FACTORY_SETTINGS_PATH; use uv run --locked python -m unittest test.test_repl.ReplTest.test_papi_24_omitted_none_and_unwired_bounds_keep_final_result. Shuffled runner loads ReplTest methods starting test_papi_24 and uses random.Random(seed).shuffle.
- npm run check and standalone npm run check:test-policy pass after correction. Full modified file run uv run --locked python -m unittest test.test_repl: 128 total, 125 pass, 1 failure and 2 errors. Same three previously reproduced baseline failures remain: PAPI-14 factory.progress vs rlm.run ordering, eager asyncio import assertion, deferred-boot ready timeout. No unrelated fixes or skipped tests. Environment remains macOS arm64/Python3.11.11; no new Windows/live-provider evidence.
- Evidence: /tmp/papi-24-evidence/notifier-red.txt, notifier-green.txt, notifier-seed24.txt, notifier-seed2401.txt, notifier-check.txt, notifier-test-policy.txt, notifier-full-repl.txt. Prior host/faux-provider seed evidence above remains from candidate 695489ef8; host code is unchanged in this correction. Documentation now states the per-handle/thread fallback explicitly.
- Three correction files: prime-agent-runtime/src/rlm/bash.py, prime-agent-runtime/test/test_repl.py, packages/coding-agent/docs/rlm.md. Published evidence under the owner-coordinated expected-tip window; status and milestone unchanged. No merge, release, activation or restart.

Final owner verification for code 4bd5f3d11a0576ee06aff0c1ea7d7e120d6bb651, based on 567135496a9d2e57febb94a04e86f26dfbe104b5: bounded waits require the completion notifier on the originating cell event loop. A real socket-gated worker asyncio.run case failed on 9e2aee8877e4c60d5ccbfeccfd97e0eb392891aa by scheduling a deadline, then passed with final BashResult and exit 7. All six focused process tests passed with seeds 24 and 2401, including a wired same-handle snapshot and one completion, short/default/unwired and worker fallback, and cancellation. Repository and test-policy checks passed. Full REPL: 125/128, with the same three documented unchanged baseline failures; host owner routing is composed from prior unchanged host coverage, not new live-provider or Windows proof. Independent Astra review of the exact code found no material issue; owner and overseer accepted the bounded v0.10.1 behavior. No v0.10.3 policy, code integration, or release in this publication.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Implemented opt-in ordinary bash bounded awaits with separate BashSnapshot, same live handle and existing owner-session completion route. Default/None/unwired callers retain BashResult and completion-waiting behavior. Corrected the reviewed missing-notifier gap: a handle created through asyncio.to_thread falls back to final BashResult because no notifier was actually registered; no new routing or protocol. Deterministic real-process RED/GREEN regression and all six focused tests pass both shuffle seeds; repository checks pass. Full REPL suite remains 125/128 with three documented baseline startup/factory failures. Prior candidate and review history retained. Candidate awaits Conversation review; status remains In Progress.

Reviewed v0.10.1 bounded shell-wait candidate: 4bd5f3d11a0576ee06aff0c1ea7d7e120d6bb651. Worker handles without a notifier on the cell loop keep final-result waits. Focused regressions passed; three unchanged baseline REPL failures remain. Ready for integration review; not merged or released.
<!-- SECTION:FINAL_SUMMARY:END -->
