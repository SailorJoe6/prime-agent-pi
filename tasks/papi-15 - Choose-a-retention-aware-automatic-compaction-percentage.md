---
id: PAPI-15
title: Choose a retention-aware automatic compaction percentage
status: Ready for Merge
assignee: []
created_date: '2026-11-22T22:18:00Z'
updated_date: '2026-12-05T19:45:00Z'
labels: []
milestone: m-1
dependencies: []
references:
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/a498cbd49321f932e2c8bfe62a8777277f94f489
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/6cd28f90e2391441850485c94b3ff099f579ef7a/packages/coding-agent/src/core/compaction/compaction.ts
documentation:
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/dfba53a40c277c8341930024b014ffbdaf7e1e68/docs/upstream-feature-inventory.md#python-shell-and-durable-session-control
  - packages/coding-agent/docs/compaction.md
  - packages/coding-agent/docs/settings.md
modified_files:
  - packages/coding-agent/docs/compaction.md
  - packages/coding-agent/docs/settings.md
  - packages/coding-agent/src/core/compaction/compaction.ts
  - packages/coding-agent/src/core/settings-manager.ts
  - packages/coding-agent/test/compaction.test.ts
  - packages/coding-agent/test/settings-manager.test.ts
  - packages/coding-agent/test/suite/agent-session-compaction.test.ts
  - packages/coding-agent/.changes/papi-15-compaction-percentage.md
  - packages/coding-agent/src/core/agent-session.ts
type: feature
ordinal: 15000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Expose the trigger percentage in settings while retaining reserve and keep settings, existing output headroom and hooks.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Changing a valid percentage moves the trigger for a fixed model window.
- [x] #2 Low percentages floor at retained history plus summary reserve without repeatedly compacting the same history; high settings respect available headroom.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Add `compaction.thresholdPercent` to Pi’s existing settings resolution. Match released upstream `a498cbd49`: finite numbers from 1 through 100 (fractions allowed), default 95, invalid input treated as unset. Preserve project/global precedence and independent `enabled`, `keepRecentTokens` and `reserveTokens`. Use existing settings surfaces, not a new daemon command or settings subsystem. Document configuration and effective bounds in the compaction/settings docs and add the user-facing changelog fragment.
2. Centralize the automatic threshold in `core/compaction/compaction.ts` and use it from both threshold checks in `core/agent-session.ts`. Raise the requested percentage to a floor that fits retained history and both summary budgets (upstream uses `keepRecentTokens + 2 * reserveTokens + 1`), then cap it at the safe ceiling. Preserve Pi’s existing reserve/output headroom semantics; when limits conflict, headroom wins. Keep post-compaction stale-usage and no-progress safeguards so unchanged retained history does not cause repeated summaries. Leave manual, overflow and model-requested compaction, summary budgets/content, hooks and continuation ordering unchanged. PAPI-16 is separate.
3. Extend existing settings and compaction tests. Show that two valid percentages change the trigger with the same model window and history, that a low request floors without re-summarizing unchanged history, and that a high request (or a floor above the ceiling) cannot override headroom. Cover defaults, invalid/fractional values, precedence and disabled auto-compaction. Use existing faux-provider session coverage to prove the setting reaches automatic decisions and that hooks and manual/overflow behavior remain intact. Run the affected focused suites, red controls for the added behavior, and `npm run check`.
4. AC2 review repairs: suppress repeat built-in automatic summaries for unchanged cuts, but let session_before_compact provide its own advancing retained boundary. Both threshold admission sites allow registered hooks; enforce built-in progress only after the hook returns no summary. Fresh-factory public prompt regressions cover advancing hooks, hook-present/no-summary fallback and the no-hook built-in path. Use a deterministic Date-only clock for later-response usage, prove failing pre-fix/guard-removal controls, and preserve manual/requested/overflow behavior.
5. Preserve user cancellation precedence after awaited session_before_compact: check the abort signal before interpreting no-progress fallback as a resumable skip. Public prompt/tool regression pairs a user-abort case with an ordinary declining-hook skip/resume control; retain the existing hook and duplicate-summary regressions.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Implemented the percentage threshold in the existing shared shouldCompact path (both AgentSession callers already use it), plus settings resolution, documentation and focused regression cases. No daemon wire changes. Validation in progress. This fresh Episode required npm ci; install completed without lockfile changes. npm reported 30 dependency vulnerabilities (10 moderate, 16 high, 4 critical); no dependency upgrade or audit fix is included in this task.

Validation: npm run check passed (Biome, required check:test-policy, TypeScript, installer, 31 push-guard cases, browser-smoke). Focused compaction.test.ts: 41/41; settings-manager.test.ts: 82/82; suite/agent-session-compaction.test.ts: 50/50, also 50/50 with --sequence.shuffle --sequence.seed=15 and =95. Run focused files from packages/coding-agent with npx tsx ../../node_modules/vitest/dist/cli.js --run <file>.
Red controls: reverting shouldCompact to the prior reserve-only comparison failed 10 new unit cases; bypassing settings validation/scope fallback failed 13 settings cases; returning the raw requested threshold without bounds failed 2 session and 3 unit cases; forcing resolved percentage95 failed 3 session wiring cases. All temporary mutations restored. Initial session fixture attempts failed because faux computes actual usage rather than preserving supplied Usage counters; corrected fixtures use real sized content. Existing manual, requested, overflow, hooks and goal-continuation regressions remain green. No paid/live-provider calls.
Acceptance: valid percentages move the automatic trigger for fixed windows/history; low requests floor at keepRecentTokens + 2*reserveTokens + 1, with the existing stale-usage/no-progress protections preserved; the contextWindow - reserveTokens ceiling wins over both high percentages and a conflicting floor. Optional field preserves existing extension callers. Both AgentSession sites already call shouldCompact; no session-control or daemon wire change was needed. No runtime activation, merge or lifecycle-status mutation.

AC2 repair supersedes the original no-repeat acceptance claim above. The owner reproduced fresh post-compaction provider usage above the nominal floor with an unchanged cut. Automatic threshold decisions now require the candidate cut to advance beyond the last durable firstKeptEntryId and contain new history/prefix messages. Both automatic session decision sites apply this before continuation queueing. First compaction, manual, requested, overflow and extension hooks retain their existing paths. The exact same Episode and task remain bound; 0.10.0.2 is separate.
Public-path regression: AgentSession.prompt with fresh faux response factories, built-in summarizer, contextWindow=20000, thresholdPercent=1, keepRecentTokens=5000, reserveTokens=1000. Prompts have lengths 800,32000,short,short,32000. Clean pre-fix RED exited 1 with summary-provider counts [0,1,2,3,4], expected [0,1,1,1,2]. GREEN confirms [0,1,1,1,2], stable durable retained boundary during short turns, later boundary advancement, exactly two non-hook compactions and five normal responses. No paid/provider API calls.
Repair validation: package-root npx tsx ../../node_modules/vitest/dist/cli.js --run test/suite/agent-session-compaction.test.ts passed 51/51, also 51/51 at --sequence.shuffle --sequence.seed=15 and =95. Focused compaction.test.ts 41/41 and settings-manager.test.ts 82/82 passed. npm run check passed, including required test-policy, TypeScript, installer, 31 push-guard cases and browser smoke. Initial check caught unsupported test findLast; replaced with filter(...).at(-1), then validation passed. An early regression run used a bad request classifier and a later extra run raced production edits; neither is counted as clean RED evidence. Only the completed classifier-correct run before caller changes is clean RED.
Ticket write/publication uses the separately granted exclusive owner window for one coherent repair/evidence update; status stays In Progress pending owning Conversation review. No merge, activation, release, lifecycle status change or ownership edit.

Hook regression repair supersedes the earlier claim that the pre-hook progress guards preserved hooks. Both automatic threshold admission sites now permit a registered session_before_compact handler when the built-in cut cannot advance. Only threshold compaction asks the shared core to require built-in progress; that check runs after the hook and only in the no-custom-summary fallback, before auxiliary model resolution or summary provider calls. Hook-provided summaries/cancellation retain their existing handling. Manual compact has no new restriction; requested/overflow pass false. No daemon wire change, release, activation, ownership or lifecycle-status changes.
Public prompt proof uses fresh faux response factories, a fixed16k threshold (100k window,16%,reserve1k,retention5k) and68k-character retained user turn. The advancing hook chooses the latest user entry: exact pre-fix deterministic RED produced1 compaction instead of2; GREEN produces2 hook-owned entries with distinct advancing boundaries, removes the oversized retained turn from model context and remains usable. A registered hook returning no summary yields built-in summary-provider counts0/1/1/1/2 and stable cuts on short turns, then compacts again when history advances. Removing only the new fallback guard yields the required failing0/1/2/3/4 control; exact fixed production bytes restored afterward. Existing no-hook public-path no-repeat regression remains green.
Fixture failures are not hidden: first advancing fixture used pre-created responses and findLast; corrected to fresh factories/filter.at. Initial20k fixture also hit overflow and was corrected to100k/16% to isolate threshold behavior. A fresh-factory GREEN still failed because a new response could share the previous compaction millisecond and be rejected by the existing stale-usage check. Pinned-Date diagnostics reproduced this; both new tests now use a Date-only fake clock advanced1s before each public prompt, without sleeps or production timestamp changes. Clean acceptance proof is red-deterministic.log and green-deterministic.log; earlier attempts/diagnostics are excluded.
Validation: package-root npx tsx ../../node_modules/vitest/dist/cli.js --run test/suite/agent-session-compaction.test.ts passed53/53; --sequence.shuffle --sequence.seed=15 and=95 each53/53. compaction.test.ts41/41 and settings-manager.test.ts82/82 passed (176 focused tests total). npm run check passed with no final fixes, including test-policy, TypeScript, installer,31 push-guard cases and browser smoke. No paid/live-provider calls. Full RED/GREEN/control/seed/check logs: /var/folders/4_/twy0wz3s1mq650wnqzn1b8rr0000gq/T/papi15-hook-red-zqibib60. Parent inspected actual outputs and diff; production reader found no concrete blocker. Task status remains In Progress for owning Conversation review.

Cancellation-precedence repair addresses the owner finding at 1d2bf31e36ec9c97e547561a8f7aac812260acc5 and supersedes prior cancellation-preservation claims. Immediately after the awaited session_before_compact handler, the existing cancellation guard now checks signal.aborted OR result.cancel. The later precommit abort check remains. A user abort therefore reaches the existing non-resuming cancellation branch before the threshold-only no-progress fallback can throw a resumable skip. No wire/API changes or non-threshold redesign.
Public-path proof: fresh faux response factories,100k window/16% threshold,reserve1k,keep5k,68k-character retained user,Date-only clock advanced before each prompt. One real built-in summary establishes an unchanged retained boundary. Third conversation request invokes probe; an explicit deferred signal holds the declining hook. session.abort() is observed through the hook AbortSignal before release. Clean pre-fix RED produced4 conversation requests where cancellation requires3; no-cancel control passed with4. GREEN requires3 after abort, aborted compaction_end, no Response4 and no new summary/compaction. No-cancel control still resumes with4. Synchronization uses explicit deferred promises, no sleeps or live APIs. Initial exploratory test had an incorrect last-message assertion (durable skipped outcome); corrected to inspect last assistant before clean RED; exploratory output is excluded from acceptance proof.
Validation personally inspected: full session suite55/55; compaction41/41 and settings82/82 (178 focused tests). Session shuffled seeds15/95 each55/55; stopped on no failures. npm run check passed with no fixes, including required test-policy,TypeScript,installer,31 push-guard cases,browser smoke. Existing advancing/declining hook,built-in duplicate suppression,ordinary skip/resume,manual/requested/overflow regressions remain green. Logs: /var/folders/4_/twy0wz3s1mq650wnqzn1b8rr0000gq/T/papi15-cancellation-m7lx81zn (red.log,green-session.log,unit-settings.log,shuffle-15.log,shuffle-95.log,check.log). Production reader inspected all15420 lines before its one-line edit. Same Episode; no status/main/release/activation/merge/ownership changes. Task content updated under newly granted brief owner write window, separately from code publication.
<!-- SECTION:NOTES:END -->

## Comments

<!-- COMMENTS:BEGIN -->
author: pi-upstream-parity
created: 2026-12-05T19:07:00Z

---

Owner review of 9cba5fe20f6ab774765d422fc80e2bd9d6de4c32: AC2 is not yet accepted. Astra reproduced repeat summaries via AgentSession.prompt with fresh faux responses and the built-in summarizer (20k window, 1%, keep 5k, reserve 1k): counts 0/1/2/3, redundant summaries at the same retained boundary with empty new slices. Pre-stamped responses in the original test masked the issue. Revise the same Episode within automatic-threshold scope so unchanged history is not summarized again while real progress can still compact. Preserve manual/requested/overflow paths and hooks. Use fresh response factories and prove red/green through the public path, including no repeat summary provider call. Coordinate a separate window before any Episode task-store write.

---

author: pi-upstream-parity
created: 2026-12-05T19:18:00Z

---

Owner review of b8700890e046b08573277f3e44f89910a42eeed0: the built-in repeat-summary regression is fixed, but existing session_before_compact hook behavior is not preserved. Astra reproduced this with public AgentSession.prompt and fresh faux responses at the same 16k trigger on main and the repair: a hook choosing the latest user entry advanced on main and was never offered the advancing cut on the repair, leaving the oversized retained turn in context. Preserve a hook’s ability to supply an advancing cut while preventing the built-in summarizer from reprocessing unchanged history. Prove both with fresh public-path regressions and preserve non-threshold compaction. Same Episode, no status change; coordinate a separate window before writing Episode task evidence.

---

author: pi-upstream-parity
created: 2026-12-05T19:34:00Z

---

Owner review of b4230590413b6fe4ba0b5a9602cfa168e25ed985: advancing hooks and duplicate built-in summary suppression are verified, but a user cancellation while session_before_compact is awaiting can be treated as a no-progress skip when the hook returns no summary. Astra reproduced an extra model request after cancellation during a tool turn; the explicit cancel control did not resume. Preserve cancellation precedence over the new threshold fallback skip, without changing ordinary skip/resume or hook behavior. Prove red/green through the public prompt/tool path and retain the existing advancing-hook, declining-hook, and built-in regressions. Same Episode and status; separate window before writing Episode evidence.

---
<!-- COMMENTS:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Added compaction.thresholdPercent with retention/headroom bounds and duplicate built-in summary suppression that preserves advancing hooks. Fixed cancellation precedence after awaited hooks so a user abort cannot resume the interrupted tool turn through no-progress fallback. Public prompt/tool RED showed4 requests versus required3; GREEN preserves3 after abort and4 for normal skip/resume.178 focused tests,session shuffle15/95 and npm run check passed. Status remains In Progress for owner review; no merge,activation or release.
<!-- SECTION:FINAL_SUMMARY:END -->
