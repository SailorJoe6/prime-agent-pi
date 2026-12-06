---
id: PAPI-24
title: Yield from long shell waits and deliver completion
status: In Progress
assignee: []
created_date: '2026-11-22T22:18:00Z'
updated_date: '2026-12-06T17:03:00Z'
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
type: feature
ordinal: 24000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Released upstream v0.10.1 bounded ordinary shell waits and owner-session completion notification, adapted without changing Pi’s legacy await behavior. Preserve existing Python callers, result shape, cancellation, session IDs and records; negotiate optional wire features if needed. No persistent-shell dependency. The later v0.10.3 one-second and repeat-await policy is deferred; original requirement and provenance are retained in the plan and native history.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Short command yields final output.
- [ ] #2 On the explicit completion-aware bounded path, a still-running ordinary command yields a running snapshot with output so far and the same live handle after the configured bound; the command continues and delivers one owner-session completion, with the final result still obtainable.
- [ ] #3 Existing completion-waiting caller receives its old result through a compatible path.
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
<!-- SECTION:NOTES:END -->
