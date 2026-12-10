---
id: PAPI-177
title: Verify file completion stays responsive during indexing
status: Done
assignee: []
created_date: '2026-12-07T17:26:00Z'
updated_date: '2026-12-10T02:45:00Z'
labels: []
milestone: m-2
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.2
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/ea9d9602ec0938d9e454e8963107cd85af1565c6/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/623e8ff062938ec24ee86e5ef19c6e92eab6f992
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/tui/src/autocomplete.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/modes/interactive/interactive-mode.ts
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 177000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable v0.10.2. Outcome: File suggestions become available without a blocking filesystem scan at the keystroke and large file-tree changes do not block editor input. Pi analogue at e5c4410a5555fec75e1410d86511af48abe0cbdc: packages/tui/src/autocomplete.ts, packages/coding-agent/src/modes/interactive/interactive-mode.ts. Evidence limit: No event-level completion/index refresh trace was performed; availability of completion alone is insufficient. Read-only intake; no reproduction/test execution or confirmed Pi defect is claimed. Preserve documented extensibility, Python callers, state, selected provider/account and existing live task ownership.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 File suggestions become available without a blocking filesystem scan at the keystroke and large file-tree changes do not block editor input.
- [x] #2 Controlled index-ready/change events prove input can be handled while refresh is pending, with unchanged matching/order and correctly scoped cwd; do not enforce a flaky wall-clock benchmark.
- [x] #3 Record exact source/fixture evidence and classify already safe, architecture-specific N/A, or demonstrated defect with finite separately reviewable repair scope; do not implement based on source resemblance alone.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Pin Pi main `47eb52aa3229c37cf2559e9c05d15662df478fe1` (tree `eac4d49130109fa9f9a8745270ad6066b1902deb`) and upstream v0.10.2 #3725 `623e8ff062938ec24ee86e5ef19c6e92eab6f992`. Trace the built-in composer from `InteractiveMode.createBaseAutocompleteProvider`/`setupAutocompleteProvider` (current session cwd) through `Editor.requestAutocomplete`/`runAutocompleteRequest` and `CombinedAutocompleteProvider` to the filesystem boundary. Upstream `autocomplete/file_index.rs` builds off-thread, waits to apply watcher batches during build, and plans updates outside the state lock before publishing; `fuzzy_file_search.rs` distinguishes ready-index answers from background fallback walks. Pi's inspected `@` route instead starts an async `fd` child for each admitted lookup, waits for child close, and has a synchronous scoped-directory `statSync`; ordinary path completion has separate synchronous listing. Confirm these boundaries from the pinned code; do not conflate async request-triggered scans, synchronous metadata checks, synchronous listing, and ready-index lookup. Scope #3725 comparison to built-in `@` completion, using ordinary path completion only as a separate control. A catalog/provider rebuild is not a file-tree watcher refresh.

2. After separate execution readiness, use offline disposable roots and the existing `packages/tui/test/editor.test.ts` and `autocomplete.test.ts` fixtures. Use real `Editor.handleInput` and the existing `fdPath` injection on the real provider: a fixture child signals start with its actual argv, holds its output/exit on an explicit gate, and reports close/abort. Use fake time only to advance the editor's debounce. While the initial lookup is gated, deliver a cursor or text key and assert concrete text/cursor or `onChange` before release; separately exercise a superseding query and show stale output does not win. After a ready result, change a disposable subtree (create/remove or rename), start and hold the next lookup, prove input again before release, then observe the accepted menu's updated items. Compare this to an ungated real-`fd` before/after fixture: a fresh Pi lookup on a changed tree is not an automatic index refresh. Record launches per admitted query, completion dependence on the gate, and any synchronous path on the input stack. If source identifies a real Pi build-ready/watcher/apply boundary, drive its existing events and assert input before the held publication, then current results afterward; otherwise report the exact absent boundary, not a fabricated index event. Keep the async walk result distinct from proof about large-tree responsiveness, actual index readiness, or same-frame display.

3. Assert exact ordered suggestion values for a fixed, distinct-score corpus (including quoted or nested paths), accounting for the expected add/remove after the change. Use two disposable session roots with overlapping names and distinctive sentinels; check the effective `--base-directory` for relative queries and results from both, including a scoped subdirectory. Verify the source rebind wiring separately unless exercised by an existing fixture. Observe acceptance after child settlement via the existing editor path that applies suggestions and requests rendering; verify menu state or direct render output, not physical paint. The existing `flushAutocomplete()` drains a microtask and an immediate, and `VirtualTerminal.waitForRender()` has a timed wait; neither proves file lookup or paint completion. Use event/deferred ordering, not sleeps, polling, or elapsed-time assertions. Include a fixture-only withheld-input/result check for assertion sensitivity, labeled as such. Run targeted package-native Node tests (`node --test --import tsx test/autocomplete.test.ts test/editor.test.ts` from `packages/tui`), applicable deterministic ordering repeats and test policy only in the later authorized checkout. Label absent real fd or any skipped controls as unverified; do not treat a fake child's results as real filesystem ranking.

4. Retain exact source/fixture hashes, commands, event order, cwd/argv, editor observations and ordered result lists. Assess each criterion separately: already safe where the actual route is proven, architecture-specific N/A only for a source-backed absent race/boundary, an open evidence gap if the requested outcome is unproven, or a demonstrated defect with a finite separately reviewable repair proposal. A missing eager index alone proves neither a UI stall nor whole-outcome N/A. No production changes, new seams, live accounts/sessions, or repair in this verification plan.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Offline verification on Pi `47eb52aa3229c37cf2559e9c05d15662df478fe1` against v0.10.2 #3725: the editor handled input during a pending child-backed `@` lookup, canceled an obsolete query, and accepted the current suggestions. Real `fd` 10.4.2 confirmed ordered results and cwd scope in disposable roots. In the supplement, cursor input was handled between two batches moving 128 files each while the lookup wrapper was gated. Real `fd` began after the input and both batches; it returned the updated ordered suggestions. The fixtures show editor state and selection, not physical paint or live session rebinding.

AC1 remains partial/open. Pi launches `fd` on demand, not from an eager index with watcher publication. Scoped `@` lookup does synchronous `statSync` before child launch; ordinary path completion uses synchronous `readdirSync` and can stat matching symlinks. The tested input occurred after the scoped stat and before traversal. Large-change and synchronous filesystem responsiveness remain unverified; these source facts are not evidence of a stall. The absent eager-index event is a scoped distinction, not a blanket N/A. No production defect observed or repair made. External process/native-filesystem tracing is an unapproved option, not a requirement.

Reviewed evidence SHA-256: original `92a2ac28b5e842e111a2280528e75de888d9c9c063f3723efbb2195dcfd6753d` (200/200, test policy and restored repository check passed; fixture-only omitted-input negative); supplement `86ee3e82a5044728a75f3c0bba4b5d198117eb924a7efd5ff0a3558ecf98ddd2` (199/199 and policy passed, two serial test-file orders, not randomized cases). Exact executed fixtures and logs retained; worktree restored.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Completed offline verification of the built-in `@` file-completion behavior corresponding to v0.10.2 #3725 on Pi `47eb52aa3229c37cf2559e9c05d15662df478fe1`. The partial Implementation Notes published at `8ab387bc2` describe the earlier checkpoint, not the final disposition. The editor handled input while a child-backed lookup was pending and discarded the obsolete query. Later, a child-originated key traversed the registered TUI input route and changed editor state before acknowledgement while the same real 256-entry recursive copy was pending at a controlled traversal checkpoint. After the copy, real `fd` 10.4.2 returned the expected matching order and cwd-scoped suggestions. The corrected omitted-delivery fixture failed the expected editor-state assertion after cooperative copy drain, clean child exit and temp removal. The earlier negative timed out; its cause is unknown and it provides no sensitivity evidence. Final positive suite: 199 passed, including both serial file orders in repeat runs; test policy and restored checkout check passed.

Already safe at the observed built-in `@` boundaries. Pi walks on demand rather than publishing eager index-ready/watcher events. Scoped `@` uses synchronous `statSync` before child launch; ordinary Tab path completion uses synchronous `readdirSync` and may stat matching symlinks, which can delay input in wide or slow directories. These fixtures do not certify ordinary-path responsiveness, ungated I/O or syscall/`fd` overlap, physical paint, or zero synchronous I/O. No stall or production defect was observed, no repair was made, and the scoped architecture difference is not blanket N/A.

Reviewed evidence SHA-256: `92a2ac28b5e842e111a2280528e75de888d9c9c063f3723efbb2195dcfd6753d`, `86ee3e82a5044728a75f3c0bba4b5d198117eb924a7efd5ff0a3558ecf98ddd2`, `36871a514536196a700956fc5ea2a2da538add50dd2d849495e244e65604bda9`, `322c02108c72acf18e9c66f71dc1dae505ce5939031ba4dd63915f53c4e1b92a`.
<!-- SECTION:FINAL_SUMMARY:END -->
