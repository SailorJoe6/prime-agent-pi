---
id: PAPI-64
title: Refine factory loopback inputs and between-turn runs
status: Done
assignee: []
created_date: '2026-11-26T20:37:00Z'
updated_date: '2026-12-07T07:47:00Z'
labels: []
milestone: m-2
dependencies:
  - PAPI-13
references:
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/033eea1705c5ae953fe7cd7a5e7e7c45317e0dfe/CHANGELOG.md#L122
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/033eea1705c5ae953fe7cd7a5e7e7c45317e0dfe/CHANGELOG.md#L135-L139
documentation:
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/dfba53a40c277c8341930024b014ffbdaf7e1e68/docs/upstream-feature-inventory.md#factory-workflows-sessions-and-terminal-controls
modified_files:
  - docs/factory-definitions.md
  - packages/coding-agent/.changes/papi-64-factory-loopback.md
  - packages/coding-agent/src/core/agent-session.ts
  - packages/coding-agent/test/agent-session-recursion.test.ts
  - packages/coding-agent/test/suite/rlm-subagent-default-model.test.ts
  - prime-agent-runtime/src/rlm/__init__.py
  - prime-agent-runtime/src/rlm/factory_spec.py
  - prime-agent-runtime/test/test_factory.py
  - prime-agent-runtime/test/test_factory_spec.py
  - prime-agent-runtime/test/test_repl.py
type: feature
ordinal: 64000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Track the v0.10.2 follow-up to named factory runs, not the baseline executor.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 An optional entry input is null on first entry and gets its bound output on loopback; required entry inputs are still rejected.
- [x] #2 The factory API remains available after import rlm. Between-turn starts deliver child prompts promptly and final provider failures surface as failures, not successful empty results.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Allow only optional inputs on entry states in `prime-agent-runtime/src/rlm/factory_spec.py`. Reuse `_entry_prompts` and the existing per-run outputs in `factory.py`: with no source settlement, render the existing missing-value sentinel (`null` for JSON, `None` for text); on a transition back to entry, render the output bound by `from`. Keep source/type checks, required self-input rejection, transition limits, and existing DAG/other missing-input behavior. Test a named machine whose first child receives the missing value and whose loopback child receives a distinct real output; separately reject a required entry input before any child starts.
2. Make the existing Python factory API work in an actual REPL cell after plain `import rlm`. Trace the injected namespace in `rlm/repl.py` and package exports in `rlm/__init__.py`: the package currently loads an internal `rlm.factory` module while the callable operations are on `_RLMFactoryNamespace`. Use a narrow exposure that keeps existing package/submodule imports, injected calls, opt-in, and named-definition behavior intact. Verify `help()` and a real named `run` with status/watch through the public imported surface; do not add another API or port unrelated namespace changes.
3. Verify delivery and terminal failure through Pi’s real child runner (`AgentSession.runRlmChild`, `promptAndWait`, and existing host/collect integration). The current runner already calls the child prompt directly; first prove whether the between-turn path needs a fix rather than copying Rust’s supervisor wait logic or adding a timer. Schedule a named run or resume after the parent turn has settled and prove the child's provider receives the actual task prompt without requiring another parent turn. Fix only a demonstrated blocker, preserving active-turn ordering and cancellation. For a final provider error, carry the outcome and message of the actual child prompt (not a stale transcript result) through the existing error settlement and factory failure policy before treating any answer as success. Confirm `collect` and factory status expose failure, not empty success; preserve normal success, a recovered retry, and PAPI-23 confirmed-cancellation semantics. Use the existing failure notice rules and avoid new wire shapes.
4. Add deterministic offline regressions in the existing runtime factory/REPL and coding-agent recursion/collect suites as appropriate. Use controlled provider events or deferred promises, not sleeps, to show real dispatch, final error after retry handling, and the successful controls. Fail the new regressions on the old behavior or a targeted break if Pi already satisfies the behavior. Run changed Python tests through the runtime's `uv run` environment, changed coding-agent suites directly with multiple shuffle seeds for ordering changes, and `npm run check` plus `npm run check:test-policy`. Update `docs/factory-definitions.md` and the relevant changelog fragment. Use upstream `e08c542f4`, `9083398b3`, `815e64b51` and `fe62c04bc` at the pinned release context as behavior references, not as a baseline port.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Slice 1 selected: optional entry inputs on first entry and loopback (AC #1). Keep the existing renderer and output bindings; change machine validation only if runtime evidence supports it. Imported factory API and between-turn/provider-failure behavior (AC #2) remain for later slices.

Slice 1 implemented (AC #1): machine entry states accept only optional inputs. Existing factory prompt rendering/output settlement already provides JSON null/text None before a source settles and the bound output on loopback; no executor change was needed. Self-loop and two-state named-machine regressions cover both port types; required entry inputs (omitted optional and explicit false) are refused before child admission. Source existence, output existence, type, and optional-flag validation remain covered.

Validation (from prime-agent-runtime): `uv run python -m unittest discover -s test -p test_factory_spec.py -v` passed 7 tests; `uv run python -m unittest discover -s test -p test_factory.py -v` passed 33 tests. The optional-entry regressions failed on the original validator. Temporarily removing the required-entry guard made both required-input cases fail with ValueError not raised; restored production guard and reran both files successfully. Root `npm run check`, separate `npm run check:test-policy`, and `git diff --check` passed. No ordering/scheduling or wire changes were made. Docs and coding-agent changelog fragment updated.

AC #2 remains unimplemented/unverified in this slice: plain import rlm exposure, between-turn child prompt delivery, and final provider-error propagation. Stop after this slice for Conversation review; task remains In Progress.

Final evidence for 05dde4284efe809ce6f90f1853debd0cc13d67d2 against main dca0b6f9880a2bbf2cdf8d2e0ef00e9d9bb68182:
- AC1: tests observe both missing-value forms on first entry and the actual output on self- and two-state loopback. Required inputs are rejected before child admission. AC2: plain import rlm exposes the existing factory operations in the real REPL, preserving named definitions and opt-in. Named run/resume delivered the actual child prompt between parent turns before any dispatch change; suppressing dispatch broke the test.
- Independent openai-codex/gpt-6.2-astra review found skipped overflow recovery could report empty success on 956d99e0, then successful recovery could prematurely report an error on 8078d850. On the final commit the reviewer reran both offline reproductions: skipped recovery returns the original provider error; pending recovery remains unsettled, and actual recovered success wins. Terminal failure reaches collect and factory; unrelated later answers cannot replace the result. No material findings on the final candidate. Ordinary retry, active ordering and confirmed cancellation controls passed.
- Final native uv unittest: 177 passed. Three full TypeScript files: 133/133 passed in each of normal order and shuffle seeds 64 and 6401. npm run check, check:test-policy and git diff --check passed. Old-candidate controls failed on empty success and premature settlement; broad capture through quiescence failed by returning an unrelated answer. No live providers used.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Merged and published to main at 05dde4284efe809ce6f90f1853debd0cc13d67d2. Optional entry inputs use the missing-value sentinel on first entry and bind settled output on loopback; required entry inputs are rejected. Plain import rlm retains the existing named factory API and opt-in. Between-turn run/resume delivered the actual child prompt without a scheduling change. Collect and factory now distinguish final provider failures from recovered answers, preserving ordering and confirmed cancellation.

Validation: 177 Python tests passed on unchanged runtime bytes. The normal 133-test TypeScript run started before Biome rewrapped the test-only collectOverflowChild chain (b5ffe93d2 to d2eeca3d7; arguments, casts and assertions unchanged). Seeds 64 and 6401 each passed all 133 tests on final bytes. Production runner 9394ab71e was unchanged. npm run check passed and reported one file fixed; check:test-policy passed. Offline negative controls exposed skipped-overflow empty success, premature failure on successful recovery and unrelated output replacing the recovered answer. Independent openai-codex/gpt-6.2-astra reviewed the exact final candidate and independently reran the skipped and successful overflow reproductions, not the full suites. No material findings remained. No live-provider or cross-platform validation is claimed.
<!-- SECTION:FINAL_SUMMARY:END -->
