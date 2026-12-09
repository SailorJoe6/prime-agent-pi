---
id: PAPI-175
title: Verify saved roster selection and family publication
status: Done
assignee: []
created_date: '2026-12-07T17:26:00Z'
updated_date: '2026-12-09T21:34:00Z'
labels: []
milestone: m-2
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.2
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/ea9d9602ec0938d9e454e8963107cd85af1565c6/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/80a0d9c239f4a45dba0b0f2cc7ba72d4137a8e03
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/fccecd04884d2523564fb1b0447e15e265f62200
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/modes/agents-view/agents-view-mode.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/modes/daemon/daemon-session-list.ts
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 175000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable v0.10.2. Outcome: Returning from switch/new/fork/resume selects the exact session left, including late-loaded rows, and reopening publishes saved passive children before the first relevant roster snapshot. Pi analogue at e5c4410a5555fec75e1410d86511af48abe0cbdc: packages/coding-agent/src/modes/agents-view/agents-view-mode.ts, packages/coding-agent/src/modes/daemon/daemon-session-list.ts. Evidence limit: PAPI-29 scopes New and PAPI-31 pages saved sessions; neither establishes this full reopen/late-publication ordering. Read-only intake; no reproduction/test execution or confirmed Pi defect is claimed. Preserve documented extensibility, Python callers, state, selected provider/account and existing live task ownership.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Returning from switch/new/fork/resume selects the exact session left, including late-loaded rows, and reopening publishes saved passive children before the first relevant roster snapshot.
- [x] #2 Use delayed catalog/worker-publication fixtures and a disconnected opener; require durable identity selection and no lost passive child without hydrating unrelated kernels.
- [x] #3 Record exact source/fixture evidence and classify already safe, architecture-specific N/A, or demonstrated defect with finite separately reviewable repair scope; do not implement based on source resemblance alone.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Pin the verification to Pi main `47eb52aa3229c37cf2559e9c05d15662df478fe1` (tree `eac4d49130109fa9f9a8745270ad6066b1902deb`); record any later verified main used to execute it. Compare the released behavior of v0.10.2 commits `80a0d9c239f4a45dba0b0f2cc7ba72d4137a8e03` (return focus) and `fccecd04884d2523564fb1b0447e15e265f62200` (saved family publication), not the Rust implementation. PAPI-29 New and PAPI-31 paging are controls, not proof of either full outcome.
2. Drive the real chat-to-roster return and list reconciliation in `runAgentsViewMode` / `agents-view-mode.ts`, using the existing `agents-view-mode.test.ts` TUI/client seams and existing interactive/faux harness where needed. Table the switch, New, fork and resume cases. Capture the durable session ID of the chat actually left (destination/new/fork ID as appropriate), following the real transition result rather than injecting the expected selection. Include same-title distractors, reordered rows and a changed runtime handle on reopen. Hold the target row behind a deferred saved-catalog page or roster response while a distractor is visible; release it after the first render. Assert the pending target survives and the resulting selected/action target is the exact durable session, not the old row index, title, parent or stale handle. Cover an immediate-row control.
3. Use `daemon-mode.test.ts` / `daemon-session-list.test.ts` and the existing disposable daemon and synthetic saved-ledger/session fixtures. Seed a reopened root with an already persisted passive child and an unrelated saved family. Exercise Pi's actual saved-session open (`create`/resume and `attach` as applicable) and roster read path, including `list`/saved catalog and passive-family projection as used by the view. Gate the relevant worker/open publication at an existing async seam; wait for that gate to be reached, disconnect the opening client in that interval, and observe independently with a second client. Release the gate in a controlled order. Capture the first snapshot or list response that exposes the reopened root, not a later refresh; it must already identify the saved child exactly once with the correct parent and passive state. An unrelated pre-open list is not the result. Check zero unrelated kernel/runtime hydration at the existing factory/provisioning seam; metadata reads are allowed. Include an ungated connected control. If Pi has no independent worker-publication boundary on this route, document the source-backed difference and exercise the equivalent delayed open/projection ordering; do not count a fake worker signal alone as proof.
4. When execution is separately authorized, run the focused existing suites from the coding-agent package with the repository's Vitest command, concrete deferred/event gates (no sleeps or retries), isolated temporary state and faux provider only. Record source/fixture hashes, commands, observed gate and snapshot order, selected IDs and hydration counts, and any uncovered routes. Use a fixture sensitivity check where practical to distinguish wrong-row or late-child behavior from a working assertion. Classify each outcome as already safe, architecture-specific N/A with evidence, or demonstrated defect with a finite separate follow-up. Inconclusive evidence stays open. No production repair, release claim, live provider/account or user-session access, new framework, or protocol/schema change is in this spike.
<!-- SECTION:PLAN:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Already safe at the observed boundaries on Pi `47eb52aa3229c37cf2559e9c05d15662df478fe1` (tree `eac4d49130109fa9f9a8745270ad6066b1902deb`), against the two v0.10.2 source references in this task. Offline TUI fixtures exercised the switch, New, fork and resume handlers with synthetic replacement state and verified exact durable selection when the target row arrived late. The direct daemon list included the passive child and invoked only the root runtime factory. In the supervisor fixture, the opener departed through the real close handler while worker snapshot apply awaited the ledger; the first root-visible `roster_update` included the saved child exactly once under the correct parent, with no active child handle or unrelated worker admission or request.

Original evidence manifest SHA-256 `288dda1039d651fd401bef41c822312b94837b6a622a1305a476f20c628385f1`; supervisor supplement SHA-256 `43fb48c94321d14045344bdb8e88437d36501cf88cae6ae28da17961c542b730`. Both retain exact fixture sources, source hashes, commands and logs. Original focused checks passed 8/8 and the supervisor suite passed 31/31, each at shuffle seeds 175 and 3722. Test policy and restored `npm run check` passed. Fixture-only negative controls caught wrong selection and missing-child assertions, including a withheld ledger edge; they were not production mutations. Synthetic replacement state, worker admission, frame transport and in-memory sockets do not prove full PTY, physical socket or worker-process behavior. No demonstrated Pi defect, architecture N/A finding, production change, repair, or full parity claim.
<!-- SECTION:FINAL_SUMMARY:END -->
