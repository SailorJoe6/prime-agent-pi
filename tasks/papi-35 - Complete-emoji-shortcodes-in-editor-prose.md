---
id: PAPI-35
title: Complete emoji shortcodes in editor prose
status: In Progress
assignee: []
created_date: '2026-11-22T22:18:00Z'
updated_date: '2026-12-15T23:39:00Z'
labels: []
milestone: m-4
dependencies: []
references:
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/aa13637d7d684a241d9c4e46d7c533661a0d74dd
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/6cd28f90e2391441850485c94b3ff099f579ef7a/packages/tui/src/autocomplete.ts
documentation:
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/dfba53a40c277c8341930024b014ffbdaf7e1e68/docs/upstream-feature-inventory.md#commands-installation-and-terminal-controls
type: feature
ordinal: 35000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
v0.10.4 emoji completer. Prompt editor/completion settings. Preserve extension completions, raw text when disabled, configurable controls.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A word-start two-character prefix offers matching suggestions.
- [ ] #2 Fenced code and disabled setting leave text literal.
- [ ] #3 Only explicit menu acceptance replaces the shortcode with the selected emoji.
- [ ] #4 Typing a closing colon or a space dismisses the menu and preserves the typed text, including the delimiter.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
## Scope and source
Implement the existing four acceptance criteria under docs/product-contract.md, preserving the public v0.9.8 editor/provider extension contracts. Released upstream aa13637d7d684a241d9c4e46d7c533661a0d74dd is the behavior reference; use its final explicit-acceptance behavior, not its superseded automatic closing-colon conversion. Baseline inspected: committed Pi 976fe8c569a001ad87d6d524364a3345471fc927. Rebase the implementation choices against the actual approved implementation checkout; neither frozen P318 nor mutable Builder work is authority for this task. This plan does not authorize implementation or claim parity completion.

1. Add a small emoji shortcode matcher and bundled GitHub-shortcode/Unicode catalog to the TUI. Match released emojis 0.9.1 data/aliases (Cargo.lock checksum 589871e639330783bc20ad89d32ac1b049e02c273d96c907ca27478c8bc674a2); verify source licensing and retain attribution when acquiring the catalog during separately authorized implementation. No runtime network lookup, Rust runtime, generic completion framework, or unrelated dependency upgrade. Offer prefix matches after at least two name characters after a word-start colon, e.g. :he; order shortest shortcode first and show emoji plus :shortcode: labels. Exclude inline backtick code, matching ```/~~~ fenced blocks (the other marker does not close the fence), embedded a:b:c/std::fmt, times and URL-path colons. Unknown names remain literal.
2. Integrate into the existing Editor completion request/menu/accept paths in packages/tui/src/components/editor.ts and autocomplete.ts. Reuse SelectList, request cancellation/current-text-and-cursor checks, undo and configurable tui.input.tab/tui.select.confirm/tui.select.cancel controls. Keep old provider signatures and extension wrappers intact; do not replace extension/custom providers or require existing custom editors to implement a new method. Prefer an internal emoji fallback only when the installed provider supplies no suggestions for the valid shortcode context, keeping extension/custom suggestions authoritative and existing public provider/item/result shapes unchanged. Keep reusable/editor-modal behavior unchanged unless enabled through optional editor configuration; the prompt host opts in using the effective setting. Leave slash commands, argument completion, @/# and file completion behavior unchanged. Emoji acceptance must re-find a valid token at the current cursor, replace only that token, preserve suffix text and Unicode cursor correctness, create one undoable edit and not submit the prompt. A stale menu with no valid token must leave text unchanged. Do not auto-accept a single emoji suggestion through the forced-file fast path. Typing colon or space cancels the emoji menu/request and preserves the complete typed text including the delimiter; delayed earlier results cannot reopen it. Typing, paste and ordinary submit do not rewrite literal shortcodes.
3. Add persisted emojiShortcodes with default true through Settings/SettingsManager, and a toggle in the existing settings selector's editor controls. Follow current global/project override and save behavior. Apply the effective value when constructing/reloading the default editor and changing the setting live; disabling cancels pending emoji suggestions without modifying text. Preserve setEditorComponent/addAutocompleteProvider and custom editor ownership; propagate only optional supported editor configuration, including when swapping back to the default editor. Do not introduce daemon commands or require new settings methods on third-party editor components.
4. Add observable regression coverage in the existing editor.test.ts and settings-manager.test.ts, plus the appropriate existing settings/interactive suite (or one module-owned suite if absent). Cover all four ACs through input/menu selection and final text: :h versus :he, prefix ordering, disabled and fenced/mixed-marker/inline-code cases, literal embedded colon/time/URL inputs, colon/space dismissal, both configured accept keys, remapped keys, no submit on acceptance, cursor movement/stale menu, Unicode suffix and one-step undo. Check default/global/project/persisted settings and live disable, and keep extension/provider slash/argument/@/#/file completion working. Use concrete completion signals/deferred promises or fake clocks for stale-result ordering, never sleeps/polling/retries or paid providers. Prove new tests fail with the covered production behavior temporarily reverted/stubbed, then restore it; keep existing module suites rather than per-issue test files.
5. During authorized implementation, directly run every changed focused test from its package root, repeat ordering-sensitive coverage with distinct shuffle seeds stopping on the first failure, and run npm run check plus npm run check:test-policy with full output. No npm test/build/dev. Update settings/keybinding usage docs as needed and one user-visible changelog fragment per touched package. Report actual passing checks and remaining limits; leave the four ACs unchecked until implementation evidence supports them. No release, activation, merge or full-parity claim is included.

The listed files and techniques are proposed implementation choices, not extra acceptance requirements. All four existing ACs remain unchanged. No code, tests, dependencies, runtime resources or new actors were created during planning.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
PAPI-35 implementation constraints from Root’s separate authorization:
- Use only this isolated task Episode on the selected host. Preserve all four ACs, public v0.9.8 provider/completion/custom-editor interfaces, extension priority, configurable keys and effective settings. Implementation techniques may change within that scope.
- New task resources are capped at 2 GiB total checkout plus own frozen dependencies/tools, and 128 MiB total control/test/evidence, while retaining a full 128 MiB host-free reserve. Keep all older Source/P192/discovery/planning charges, reservations, worktrees and evidence untouched. Do not borrow another owner’s runtime, environment, dependencies or dirty code. No allocation merely to test fit. Use task-owned package caches and temporary paths; stop before exceeding the caps.
- Necessary released-compatible emoji catalog/source/license acquisition is allowed with provenance and attribution. Honor the dependency age policy. No real provider calls, paid tokens, kernel prewarm or unrelated Python bootstrap. Preserve approved startup recovery; no global activation, restart, live repair, merge, release, tag or old-resource cleanup.
- New agents/reviewers must retain the owner’s current provider/authentication route and use only eligible GPT6.1 Astra/Sol, never 6.2/Terra or a provider fallback. No extra actor outside canonical independently scoped review without owner authority.
- Shared Backlog edits use the owning Conversation’s fresh bounded grant naming PAPI-35, the current direct task-ref tip, named writer and permitted fields. Preserve unrelated tasks, staging and history. Before native mutation obtain that grant; publish only its approved fields and report the exact revision/blob/readback for owner verification and slot release. The Conversation owns lifecycle status. Keep interim evidence outside the shared task. This coordination rule does not require unrelated code, tests or read-only reviews to stop.
- Run focused offline observable tests, every modified test directly, real negative controls with production behavior restored, and ordering seeds stopping at the first failure; retain all failures. Run full check and test-policy output. No unchanged retries, skips, weakening or deadline growth. Stop after the canonical single implemented/pushed slice and report actual code/check/publication evidence; no accepted-candidate claim before independent read-only review.

HISTORICAL LOCAL / UNPUBLISHED EVIDENCE — PAPI-35 first-slice checkpoint captured before the publication hold was lifted. The code below remains a local, incomplete checkpoint, not an accepted candidate. The earlier hold is retained as history; it is no longer the current publication blocker.

Local code checkpoint: bf80c98ed3f9ea5f431a22f737b801ed1ee06b90 on the isolated Episode branch (base 976fe8c569a001ad87d6d524364a3345471fc927). Added opt-in reusable-editor emoji fallback, the complete 1,913-alias emojis 0.9.1 catalog with checksum/source-map verification and MIT/Unicode notices, explicit configured menu acceptance, literal delimiters/paste, context matching, cursor/suffix/undo handling, documentation and a TUI changelog fragment. No code push was made under the former hold. Public provider signatures/item/result shapes were not changed; independent review nevertheless found the two unresolved provider-behavior defects below.

Historical local validation: 205 editor tests passed with node --random-seed=353 and --random-seed=354 --test --import tsx test/editor.test.ts from packages/tui. These seeds shuffled the context and pending-action TABLES only, not all 205 tests. Full npm run check and standalone npm run check:test-policy exited 0. The first check failed on the new test helper's Promise.withResolvers type availability and a lint info; corrected outputs and all failures remain retained. Ten negative production controls exited 1 as intended. The first nine have explicit restored True True output. The tenth (pending-extension-preservation) used the retained try/finally restoration and was followed by successful focused runs and verified candidate hashes, but has no separately printed restoration boolean or before/after digest. Do not interpret that as a dedicated tenth restoration assertion.

Evidence is retained in this Episode's ignored .prime-claw/papi-35-control/: checkpoint.json, editor-checkpoint-seed353.log, editor-checkpoint-seed354.log, check-preserve-extension.log, test-policy-publish-hold.log, negative-results.json and negative-{label}.log. Exact command/exit/restoration journal references were supplied to the owner for independent review. Task-owned frozen dependencies were installed without lifecycle scripts; no paid/live-provider calls or extra implementation actors were used. Historical measured total checkout/dependencies/cache/tmp/control was 623928 KiB, control 588 KiB, host free 71870628 KiB. Before this native checkpoint, measured total was 623908 KiB, control 592 KiB, host free 71202184 KiB; all remain within the 2 GiB / 128 MiB caps and 128 MiB reserve. Older resource charges and reservations were not credited, reset or cleaned.

Independent-review disposition: the owner accepts two provider-interface defects for a LATER canonical in-scope revision, not as repaired or as an accepted candidate: (1) explicit Tab on shortcode-like setText/history content must retain existing force/shouldTriggerFileCompletion semantics before emoji fallback; (2) live disable while old emoji UI is visible must preserve a newer pending extension lookup. Both remain unresolved in this checkpoint. This note grants no new execute, repair, test run or implementation slice.

Remaining implementation also includes prompt Settings/SettingsManager persistence, default-on effective prompt setting, settings selector and custom/default-editor reload wiring. Task remains In Progress with all four ACs unchecked (0/4). No plan/spec/AC/final-summary/status/reference/documentation changes, version/package changes, new CI, release, activation, main merge or cleanup are part of this checkpoint. Only this Implementation Notes append and the CLI-generated timestamp are authorized here.

CANONICAL REPAIR SLICE — implementation report for independent owner review, not an accepted candidate or task completion.

Published code: 482b9eb9b6bbada8bcf9ec04c61db7fdc523e23f, parent bf80c98ed3f9ea5f431a22f737b801ed1ee06b90, isolated branch JLanders/prime-agent-papi-35-episode-98aa7834. One normal non-force code push exited 0, creating the direct Episode branch and upstream. Direct remote ref matched the exact head; GitHub raw exact-commit reads of all four changed paths returned HTTP 200 and matched local bytes. The earlier local bf80 slice is now included in that published branch history, not retroactively accepted.

Repaired the two owner-disposed provider defects: explicit configured Tab on shortcode-like setText/history/programmatic content now follows the installed provider's existing force/shouldTriggerFileCompletion path before fallback; emoji remains excluded from single forced-item auto-apply. Live disable clears an older visible emoji menu without aborting a newer authoritative extension lookup; current disabled state suppresses emoji fallback. Public provider signatures/item/result shapes and configurable controls remain unchanged. Changed editor.ts, existing editor.test.ts, docs/emoji-shortcodes.md and the existing TUI fragment only.

Observable regressions: force-only provider collision on :hear through setText, history and insertTextAtCursor, with remapped Tab, allowed/vetoed provider trigger, final text/menu/non-submission and undo checks. Replaced the earlier no-visible-menu pending-extension case with visible :he emoji menu -> edit :hea -> deferred provider-start signal -> disable -> delayed extension result retained and explicitly accepted; its empty-result counterpart proves disabled fallback stays suppressed. No sleeps, polling, live/paid providers or new actors.

Validation: both pre-repair baseline runs exited 1 (all six force/veto cases failed; delayed extension-result case failed). Four subsequent production negative controls each exited 1: restored old Tab routing, restored cancel-on-disable, removed disabled-fallback guard, removed forced-emoji exclusion. Every control has explicit equal before/after source SHA-256 restoration evidence and unchanged-test verification in repair-negative-results.json and the native session journal. The fourth control's REPL orchestration emitted an unawaited-coroutine warning; explicit restoration then ran and the source/test checks passed. This is not a project-test pass or hidden failure. All negative outputs remain retained.

Full existing editor file: 212/212 passed under node --random-seed=355 and 356 --test --import tsx test/editor.test.ts from packages/tui. Full npm run check exited 0, with Biome formatting one test file; full output retained. Post-format direct editor runs under seeds 357 and 358 also passed 212/212. These seeds shuffle only the existing context/pending-action TABLES, not all tests or the new fixture tables; no seed failures or retries occurred. Standalone npm run check:test-policy exited 0. Four negative controls restored source SHA-256 f255ff902de5a6e957db8b09fb0b887e69987919dc585030ef8775140b5306a8; final formatted editor test SHA-256 b3bdcaff0bd8f5ba4b478f1b9f42eb26294c0b6e5001536f8081d9f1a2b702af. Prior historical failures and the tenth-control restoration limit above remain unchanged.

Evidence: .prime-claw/papi-35-control/repair-checkpoint.json, repair-negative-results.json, repair-negative-*.log, repair-focused.log, repair-editor-seed355.log through repair-editor-seed358.log, repair-check.log and repair-test-policy.log. Own frozen dependencies/environment only. Measured checkout including own dependencies/cache/tmp/nested store/control was 620664 KiB, control 724 KiB, host free 75966768 KiB before native authoring; existing caps and the full reserve remain satisfied. Older charges, reservations, seals, history and resources were not credited, reset or cleaned.

Remaining ordinary task work includes prompt Settings/SettingsManager persistence, effective default-on prompt setting, settings selector and custom/default-editor reload wiring. Task remains In Progress, all four ACs unchecked (0/4). Stop after this repaired/published slice for independent owner review. No version/package/build/new CI/release/activation/main merge/tag/restart/cleanup or accepted-candidate/Done/full-parity claim. This short native grant appends Notes and CLI timestamp only; it grants no next slice.
<!-- SECTION:NOTES:END -->
