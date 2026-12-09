---
id: PAPI-176
title: Verify pending top-of-history scroll is retained
status: Done
assignee: []
created_date: '2026-12-07T17:26:00Z'
updated_date: '2026-12-09T22:20:00Z'
labels: []
milestone: m-2
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.2
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/ea9d9602ec0938d9e454e8963107cd85af1565c6/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/bbe4f4cfdaa85733743a869c11f8c5c78e78c72c
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/modes/interactive/interactive-mode.ts
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 176000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable v0.10.2. Outcome: PageUp/wheel input that reaches loaded history top while an older page is pending takes effect when that page arrives. Pi analogue at e5c4410a5555fec75e1410d86511af48abe0cbdc: packages/coding-agent/src/modes/interactive/interactive-mode.ts. Evidence limit: Existing paging is not proof of preserving an input intent during deferred page completion. Read-only intake; no reproduction/test execution or confirmed Pi defect is claimed. Preserve documented extensibility, Python callers, state, selected provider/account and existing live task ownership.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 PageUp/wheel input that reaches loaded history top while an older page is pending takes effect when that page arrives.
- [x] #2 Gate the older-page response with a deferred event; check viewport anchoring and no duplicate/oversized scroll after prepend.
- [x] #3 Record exact source/fixture evidence and classify already safe, architecture-specific N/A, or demonstrated defect with finite separately reviewable repair scope; do not implement based on source resemblance alone.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Pin the examined Pi commit/tree and upstream v0.10.2 #3724. Trace fullscreen PageUp and wheel through TUI input and FullscreenViewport.scrollBy to rendered rows, then trace where older rows come from in the same selected chat. On the planning base, renderInitialMessages/getInitialSnapshot and rebuildChatFromMessages/getSessionContext rebuild a recent tail; daemon readSessionTranscript paging is an agent-observe surface, not evidence of a scroll-triggered prepend. Confirm whether a real older-page completion can affect this viewport before choosing the fixture path.

2. Use the existing fullscreen.test.ts VirtualTerminal setup and uniquely numbered synthetic transcript rows at fixed geometry. Drive both real inputs from within the loaded window (calibrate page/wheel movement), near the top (observe the distance available before clamping), and at the loaded top. If a real same-chat older-page boundary exists, gate that response at its existing async test seam with separate entered/release promises (the createDeferred pattern); require a recorded request and a still-pending response before sending the measured input. Compare a no-input prepend control against the PageUp and wheel cases: capture the top transcript row ID and screen position before the input, while pending, on the first frame after release, and on a later render with no input. Require the same anchor on prepend alone and the intended one-time movement relative to it when input is pending, bounded by available older rows. Check release before and after an intervening paint where the real seam permits. Use render/apply completion, not sleeps. If no such path exists, verify resident-top clamping and current tail/rebuild boundaries with existing fixtures only; a deferred getInitialSnapshot/getSessionContext can distinguish a snapshot rebuild from a page response, but must not stand in for one. Do not inject an artificial prepend and call it production coverage.

3. Run only the focused existing package suites and relevant policy checks in a separately authorized disposable offline checkout; use fake terminal/synthetic sessions, and faux only if a runtime is needed. Retain exact source and executed fixture hashes, commands, gate/paint order, row IDs and distances, and passing controls or exact failures. Where a real deferred path is exercised, check that the observable assertions detect lost or doubled movement with a fixture-only negative control if feasible. Report already safe only at verified boundaries, architecture-specific N/A only with a source-backed explanation of why this race cannot arise while explicitly accounting for older-history access, or a demonstrated gap with finite separately reviewable repair scope. If the boundary cannot be established, report the remaining evidence gap; no presumed defect, production change, protocol/schema change, real user transcript, live provider call, or broad parity claim.
<!-- SECTION:PLAN:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Architecture-specific N/A for the v0.10.2 #3724 deferred viewport-prepend race on Pi `47eb52aa3229c37cf2559e9c05d15662df478fe1` (tree `eac4d49130109fa9f9a8745270ad6066b1902deb`). The built-in fullscreen viewport clamps PageUp and wheel to loaded rows; it does not request an older page at the top. Initial, resync and context rebuilds replace the rendered tail rather than prepend an older page. AC1 and AC2 are resolved as inapplicable, not as behavioral passes: no deferred-page gate ran and no prepend anchoring or exactly-once movement was verified. Omitted rows do not become accessible by scrolling to the top. Tree/fork navigation, branch JSONL export and agent-observe paging are separate source-backed access paths, not equivalent scrolling or end-to-end verification.

Evidence manifest SHA-256 `9957942cce5efec92b455ccd77c296355de2383705a58b02ff5119a12a6d6518` retains exact source and executed fixture hashes, commands and logs. The fullscreen suite passed 14/14 and transcript/interactive controls passed 57/57. Observed samples showed 7-row PageUp and 3-row wheel movement, clamping at row 0. `VirtualTerminal.waitForRender` waits a tick and a fixed 20 ms before flushing terminal writes; the samples do not prove per-frame completion, and repeated row 0 does not prove a repaint occurred. Fixture-only dropped inputs triggered two expected row assertions, not a production mutation or a prepend-race sensitivity test. Test policy and restored `npm run check` passed. No production defect was demonstrated; no production change, repair or broader parity claim.
<!-- SECTION:FINAL_SUMMARY:END -->
