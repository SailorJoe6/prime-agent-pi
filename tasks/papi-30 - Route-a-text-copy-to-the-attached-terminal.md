---
id: PAPI-30
title: Route a text copy to the attached terminal
status: Ready for Merge
assignee: []
created_date: '2026-11-22T22:18:00Z'
updated_date: '2026-11-30T15:03:00Z'
labels: []
milestone: m-0
dependencies: []
references:
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/33315ed7c83cbcc7a5f092a171b6d21631821983
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/6cd28f90e2391441850485c94b3ff099f579ef7a/packages/coding-agent/src/utils/clipboard.ts
documentation:
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/dfba53a40c277c8341930024b014ffbdaf7e1e68/docs/upstream-feature-inventory.md#commands-installation-and-terminal-controls
  - >-
    docs/upstream-feature-inventory.md#commands-installation-and-terminal-controls
modified_files:
  - packages/coding-agent/src/utils/clipboard.ts
  - packages/coding-agent/test/clipboard.test.ts
  - docs/upstream-feature-inventory.md
  - packages/coding-agent/.changes/papi-30-clipboard.md
  - packages/coding-agent/src/modes/interactive/interactive-mode.ts
  - packages/coding-agent/src/modes/interactive/components/login-dialog.ts
  - packages/coding-agent/test/interactive-mode-command-usage.test.ts
  - packages/coding-agent/test/login-dialog.test.ts
type: feature
ordinal: 30000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
v0.10.0 Clipboard handling. Clipboard utility + copy feedback. Keep size limits, existing OS fallbacks, no image support promise on Termux. Mixed fix: TASK-1 may cite misleading success; don’t file it twice.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 In a fixture with two tmux clients, only the attached pane’s client receives the text.
- [x] #2 Remote OSC 52 with no acknowledgement reports forwarding, not verified clipboard contents.
- [x] #3 A local native/Termux text copy still works.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Adapt the released v0.10.0 clipboard behavior (`763094e1b6a7c17450ee8399b06cda1853847ca5`, `crates/pa-tui/src/{clipboard,osc52}.rs`; provenance `33315ed7c83cbcc7a5f092a171b6d21631821983`) in `packages/coding-agent/src/utils/clipboard.ts`. Keep the local native/tool chain, including Termux text and current platform fallbacks. Prefer terminal forwarding over remote machine tools for SSH/mosh text that fits the current 100,000-base64-character cap. Keep the oversized native fallback where available, but report success from the helper on the remote host without claiming clipboard location; do not send oversized terminal payloads.
2. In tmux, use the requesting terminal's pane context to resolve its window. Mirror the released client selection: only clients viewing that window are eligible; if mirrored, prefer the most recently active eligible client. Check clipboard policy and the destination's `Ms` capability, then pipe the text to the explicitly targeted tmux clipboard request (e.g. `load-buffer -w -t`). Never pick a client viewing another window or use an untargeted fallback that could reach it. If tmux cannot safely forward, report the limitation; preserve ordinary OSC 52 fallback when safe and allowed. Do not change tmux settings or add a clipboard readback protocol.
3. Keep `copyToClipboard(text): Promise<void>` compatible for extensions. Use a small internal outcome shared by `/copy`, fullscreen selection, and the login URL action (all in the attached UI, not the daemon): native local success, unacknowledged forwarding (suggest pasting to verify), or a truthful failure or successful remote helper result. Preserve login's stale-dialog guard. No image changes, new settings, dependencies, or clipboard state. Cover misleading success here without filing a duplicate TASK-1.
4. Use a self-contained two-client fixture: copy distinctive text from one pane, make the other window's client more active, and prove only the intended client receives the request. Exercise blocked/no-target behavior, SSH/mosh OSC 52 feedback without acknowledgement, size-limit/remote helper feedback, and local native plus Termux text at the helper boundary. Check the affected interactive and login feedback paths without touching the operator's clipboard or using real credentials. Run focused Vitest files, `npm run check`, and `npm run check:test-policy`. Add a coding-agent changelog fragment and update the clipboard inventory entry with verified coverage and limits.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Slice 1: implement explicit tmux client routing for text within the OSC 52 size cap. No native or untargeted fallback for a refused in-cap tmux route. Preserve the non-tmux and oversized native paths in this slice; SSH/mosh and interactive outcome feedback remain pending.

Slice 1 validation: isolated macOS tmux 3.6a PTYs invoking the real helper via tsx observed exact UTF-8 OSC 52 bytes on only the eligible client despite a more active client on another window; also verified newest mirrored client and no OSC for clipboard off, no viewer, or no Ms. No real clipboard was read or written. Fixture and log: Episode session-artifacts/01a228af-7936-74d8-b8ec-6ba1da5dfd30/papi30-tmux-pty.{py,log}. Focused clipboard, clipboard-binary-binding and login-dialog tests: 33 passed; npm run check passed. Termux text is tested at the helper-command boundary, not on a physical Termux device. SSH/mosh ordering and truthful UI outcome feedback remain unchecked.

Owner review accepted first-slice AC1 at 02520cbe4. Next: restore native text copy in tmux where the clipboard destination is safely local; missing SSH markers alone do not establish locality for shared or reattached tmux. No untargeted terminal writes. Prove the routing decision with stub destinations and document cases where safe routing is unavailable. Carry the remaining SSH/mosh and interactive feedback work from the plan forward.

Slice 2: retain targeted tmux forwarding. If Ms is unavailable or the payload exceeds the OSC 52 cap, permit native macOS text copy only for one viewer whose live PTY belongs to the Apple Terminal registered in Pi’s Aqua login, then recheck viewer identity. Refuse ambiguous/shared routes, policy off and uncertain sends without an untargeted write. Outside tmux, existing native/Termux text is unchanged. Stub tests verify the pbcopy route and refusals; no actual pasteboard write or physical Termux validation. All 42 focused tests passed with seeds 30 and 3052; three routing mutations failed as expected. Isolated tmux 3.6a two-client PTY rerun verified exclusive targeted OSC bytes, mirrored selection and no request with policy off, no viewer or missing Ms. npm run check (including test policy) passed. SSH/mosh preference, remote-only outcome handling and truthful /copy, fullscreen and login URL feedback remain pending; AC2 and AC3 remain open.

Slice 3 candidate: inside tmux preserve policy, cap and explicit client targeting plus the verified-local Apple Terminal fallback. Outside tmux, route in-cap SSH/mosh text to the terminal before attempting native tools; if there is no attached terminal route or the payload exceeds the cap, report remote-host fallback only on native helper success. /copy, fullscreen selection and the login URL shortcut distinguish native success, unacknowledged forwarding (paste to verify), remote-host fallback and failure. Login feedback wraps at 48 columns and ignores obsolete dialog completions. Public copyToClipboard(text): Promise<void> and local native/Termux text remain compatible. Validation from packages/coding-agent: npx tsx ../../node_modules/vitest/dist/cli.js --run test/clipboard.test.ts test/clipboard-binary-binding.test.ts test/login-dialog.test.ts test/interactive-mode-command-usage.test.ts --sequence.shuffle --sequence.seed=30 and npx tsx ../../node_modules/vitest/dist/cli.js --run test/clipboard.test.ts test/clipboard-binary-binding.test.ts test/login-dialog.test.ts test/interactive-mode-command-usage.test.ts --sequence.shuffle --sequence.seed=3052, 84/84 on each seed. From repo root: npm run check and npm run check:test-policy passed; isolated tmux 3.6a PTY fixture rerun with python3 papi30-tmux-pty.py verified targeted and mirrored OSC bytes and no output for policy off, no viewer or missing Ms (Episode session artifacts, papi30-tmux-pty-slice3.log). Five helper mutations and eleven UI regression assertions failed as expected under temporary broken variants. AC2/AC3 are covered at stub/fixture boundaries. No real clipboard, live SSH/mosh, credentials, or physical Termux validation; no Termux image change.

Review correction for 404520e42ad01bc4f996e0828549d8d61d6ec336: an SSH X11 helper may succeed on a forwarded display; helper success does not establish the clipboard location. Shared copy feedback now reports helper success on the remote host and that Pi sent no terminal copy request. No routing, cap, helper preference, API or login guard change. From packages/coding-agent: `npx tsx ../../node_modules/vitest/dist/cli.js --run test/clipboard.test.ts -t "oversized SSH X11"` failed as expected against the original wording; `npx tsx ../../node_modules/vitest/dist/cli.js --run test/clipboard.test.ts test/clipboard-binary-binding.test.ts test/login-dialog.test.ts test/interactive-mode-command-usage.test.ts --sequence.shuffle --sequence.seed=30` passed 85/85. From the repo root, `npm run check`, `npm run check:test-policy`, and `git diff --check` passed. The oversized SSH/X11 test stubs xclip on DISPLAY=localhost:10.0 and verifies the payload and no terminal write. No real SSH/X11, display or clipboard access.
<!-- SECTION:NOTES:END -->

## Comments

<!-- COMMENTS:BEGIN -->
created: 2026-11-30T15:03:00Z

---

Owner integration validation: target main 816db295327b79976ba6dc9b22e02666c0661271; tested Episode successor 6fdd4cd5a5e3ffb2b1df3407f4f3ae1357eaed77. PAPI-30 diff against the new target matches the previously reviewed diff byte for byte. In packages/coding-agent, `npx tsx ../../node_modules/vitest/dist/cli.js --run test/clipboard.test.ts test/clipboard-binary-binding.test.ts test/login-dialog.test.ts test/interactive-mode-command-usage.test.ts --sequence.shuffle --sequence.seed=30` and `npx tsx ../../node_modules/vitest/dist/cli.js --run test/clipboard.test.ts test/clipboard-binary-binding.test.ts test/login-dialog.test.ts test/interactive-mode-command-usage.test.ts --sequence.shuffle --sequence.seed=3052` passed 85/85 each. The isolated two-client tmux PTY fixture passed targeting, mirroring, policy-off, no-viewer, and missing-Ms cases; it checks terminal request bytes, not clipboard contents. `npm run check`, `npm run check:test-policy`, and `git diff --check` passed. No live SSH/mosh, physical Termux, or OS clipboard verification. Ready for Merge unchanged; no code merge.

---
<!-- COMMENTS:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Implemented and validated targeted tmux text routing, SSH/mosh forwarding with remote-host fallback, and honest copy feedback, without changing the public extension signature. Local native and Termux text are covered by stubs; the isolated tmux fixture observes terminal request bytes, not OS clipboard contents. When a helper succeeds on the remote host, Pi reports its success and that Pi sent no terminal copy request, without claiming a clipboard location.
<!-- SECTION:FINAL_SUMMARY:END -->
