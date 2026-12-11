---
id: PAPI-205
title: Verify Python card clicks do not expand sent-message bodies
status: Done
assignee: []
created_date: '2026-12-07T17:27:00Z'
updated_date: '2026-12-11T16:41:00Z'
labels: []
milestone: m-3
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.3
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/efb25e2be62507f8a13a157545d031da213abac9/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/46e823d775d77b549095a4d76b2d8a99a7c04765
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/modes/interactive/components/ipython-cell.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/modes/interactive/interactive-mode.ts
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 205000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable v0.10.3. Commit-backed outcome: clicking a Python tool card toggles that card's code/output without expanding the bodies of its sent agent messages. Those bodies follow the conversation detail level, independently of the card-local toggle; sent-message receipt summary rows remain visible at every level. Released source: 46e823d775d77b549095a4d76b2d8a99a7c04765 (#3788), retained in v0.10.3 tag efb25e2be62507f8a13a157545d031da213abac9.

Provenance conflict: the tagged v0.10.3 changelog literally says "A click on a Python card opens that card's session, not the one selected when the click began." That sentence was copied into this task's original title/Description/AC1 and doc-3 row 45, but the cited commit/PR and released Python-card renderer establish expansion independence, not originating-session navigation or delayed selection. Do not treat that navigation claim as verified, implemented, N/A, or covered by this spike; its release-note/source mapping remains explicitly unresolved. No replacement navigation feature or substitute commit is inferred.

Pi inspection pointers remain the existing e5c4410a5555fec75e1410d86511af48abe0cbdc ipython-cell.ts and interactive-mode.ts references; their applicability to the corrected behavior still needs bounded verification. This read-only provenance review inspected upstream source/tests and PR text, but ran no tests, reproduced no Pi defect, and made no classification. Preserve documented extensibility, Python callers, state, selected provider/account and live task ownership.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A click on a Python tool card expands or collapses that card's code/output without changing the visibility of its sent agent-message bodies; those bodies follow the conversation detail level, not the card-local click state.
- [x] #2 Record offline fixture evidence with a sent-message receipt for card-collapsed and card-expanded states at collapsed and full conversation detail: receipt summary rows remain visible, card-local clicks do not open message bodies, and conversation detail controls those bodies independently.
- [x] #3 Record exact source/fixture evidence and classify already safe, architecture-specific N/A, or demonstrated defect with finite separately reviewable repair scope; do not implement based on source resemblance alone.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Extend the existing conversation-click-regions suite with one synthetic Python tool result containing distinct code/output and sent-message receipt/body markers. Use the real ToolExecutionComponent and its rendered header click callback, and apply collapsed/full conversation detail through InteractiveMode's existing detail path. Verify both directions of the card-local toggle at both detail levels: code/output follows the card state, the receipt summary remains visible, and the body follows conversation detail independently. Assert the rendered result outside callbacks; no live terminal, kernel, provider, account, or session navigation.
2. Run the exact focused offline fixture first on the admitted pinned base. Source suggests the Python cell renderer uses the same expanded flag for code/output and receipt bodies. If a required assertion fails, preserve the executed fixture, source, command and log and stop with the precise failing interaction; do not commit a failing test or repair production in this spike. If the behavior passes, prove assertion sensitivity with an exact temporary mutation; restore production byte-for-byte and run the affected test file directly, focused ordering seeds as relevant, test policy and the full check.
3. Record the tested scope and classify already safe, architecture-specific N/A, or demonstrated defect. The separate originating-session navigation wording in the v0.10.3 changelog remains unresolved and outside this verification. Any demonstrated defect needs finite separately reviewed repair scope.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Read-only provenance correction proposed 2026-12-11; no task mutation or status/classification change in this review. Original title: "Verify Python card clicks keep their originating session". Original AC1: A click initiated on a Python card opens that card session even if current selection changes before the action completes. Original AC2: Gate click/navigation completion across two distinct sessions; require durable source-card identity and no redirected agent-message link action. These navigation assertions came from the exact published changelog sentence, not from the cited implementation.

Commit46e823d (#3788) adds separate card detail/conversation level inputs and renders sent-message bodies using conversation level. Its headless test a_click_toggles_only_the_clicked_component keeps the sent receipt summary visible while the queued receipt body stays collapsed after a card click. The v0.10.3 released renderer preserves that separation. PR3788 explicitly describes the same behavior and says no persistence/auth/network paths change. Its claimed test passes are upstream PR claims, not tests run by this reviewer.

Exact stable release ID443322268, published2026-11-12T17:59:11Z, non-draft/non-prerelease, tag efb25e2be62507f8a13a157545d031da213abac9. GitHub compare proves commit46e823d is after previous v0.10.2 source ea9d9602ec0938d9e454e8963107cd85af1565c6 and ancestor of v0.10.3. Tagged changelog line52/doc3 row45 conflict remains preserved, not silently corrected or counted as navigation parity. This draft neither edits doc3 nor creates another task; Root must retain/resolve that source-mapping caveat separately without inventing a feature. Status In Design, type spike, m-3, all3ACunchecked, ownership/dependencies/refs/docs/history retained. No implementation authority.

Root source-mapping disposition, 2026-12-11: preserve the exact historical v0.10.3 changelog sentence, "A click on a Python card opens that card's session, not the one selected when the click began." The supported cited implementation 46e823d775d77b549095a4d76b2d8a99a7c04765 / PR #3788 is Python-card code/output expansion independent of sent-message bodies. That is the outcome verified and repaired here. The released sentence misdescribes this cited implementation; no substitute Python-card navigation feature is inferred or counted as covered or N/A.

The bounded follow-up compared complete untruncated TUI trees at both stable tags (314 blobs each, 99 changed paths), verified unchanged click/link/handoff helper blobs, and read the relevant input and interactive-loop deltas. The actual changed origin navigation positively maps to Factory child and /resume handoff in 407aa2b2d22c4aa9478be2fe358fbf88ff450282 / PR #3798, with its own distinct release bullet, not Python-card click origin capture. Release commit d649b93c / PR #4047 introduced the disputed final sentence; the inspected PR body supplies no alternate Python-card mapping. This is source reconciliation, not proof of navigation behavior or a semantic audit of all 99 changed paths.

Exact evidence: second-pass source report SHA256 deaaba75f32b581cb81ac993bd322fccd82faf429ffce1b999214e9a75b076b4; request/source manifest SHA256 41978a80722b51101134ceb75b2baefdd4cd52c26f28bd97f144886c71ed0b9b. Preserve the earlier notes as historical review context. A separate reviewed doc-3 row 45 correction will retain the literal quote and this source mapping; this task write does not edit doc-3.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Fixed Python card clicks changing sent-message body visibility. The card toggle now controls its code and output independently; sent-message bodies follow conversation detail, and receipt summaries remain visible. The offline regression uses the actual header click callback and conversation detail path. It failed in both directions on the original source, then passed all six rendered states with the fix. All 32 tests across four related suites passed; the click suite passed with seeds 17 and 83 and after formatting. Test policy, the full repository check and normal commit hooks passed. Published to main at e15a7759de4431b9125d8c78e56805e43d69b233. The released navigation sentence misdescribes the cited Python-card expansion change; this task verifies expansion, not a session-navigation feature. No live terminal, kernel, provider, or release qualification is claimed.
<!-- SECTION:FINAL_SUMMARY:END -->
