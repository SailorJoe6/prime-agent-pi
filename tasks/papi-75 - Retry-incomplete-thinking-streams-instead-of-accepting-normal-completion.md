---
id: PAPI-75
title: Retry incomplete thinking streams instead of accepting normal completion
status: Done
assignee: []
created_date: '2026-12-06T17:12:00Z'
updated_date: '2026-12-07T15:58:00Z'
labels: []
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/pull/3197
documentation:
  - docs/product-contract.md
priority: high
type: bug
ordinal: 75000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
## Outcome
Treat a provider stream that ends mid-thinking without a terminal completion as an incomplete/error outcome so the existing session retry path can recover, rather than accepting a thinking-only normal completion.

## Released .0 reproduction
Upstream #3197 (75c1fd01c4caf6e75f5d8661fc5d5a70c0f5b3e1) first ships in v0.10.0. An offline local HTTP fixture at exact Pi .0 lineage169f689b+d33d0444 sends reasoning_content:"unfinished thought", finish_reason:null then EOF without [DONE]. Native OpenAI completions reports stopReason:stop despite no final completion. Bridging that exact native result into the existing faux AgentSession retry harness admits only1 call and no auto_retry events; expected retry plus recovered second response fails red. Evidence /tmp/papi-1-released-fix-audit-20261205/session-stream-drop-red-output.txt and session-stream-drop-regression-insertion.txt; native provider probe JSON/script retained in the same root. This is distinct from completed [DONE] with HTTP body held open (#3361), not a second copy of that defect.

## Scope and coordination
Implement minimum terminal-completion validation/error propagation preserving legitimate thinking, tool calls, valid empty responses, partial text, cancellation, retry eligibility and existing error shape. Do not retry intentional successful empty replies or suppress real provider failures. Coordinate one OpenAI completions writer with the held-open-DONE repair task to avoid overlapping production edits, while keeping separate AC and red/green evidence. Use existing provider/module and AgentSession retry suites with disposable loopback HTTP and faux providers only; no live keys/APIs/user sessions. Prove actual native result triggers existing retry and recovers; include valid terminal controls and bounded cancellation/cleanup. Read installed SDK types and full affected source, not guessed APIs. Run each modified focused suite plus deterministic ordering repetitions and required checks under docs/product-contract.md. Preserve public .9.8 extensions/Orca/Prime Claw/Python-first/state compatibility. Work only in isolated exact .0 lineage checkout, no later-main sweep. Parent retains independent review/merge/release; no install/activation/restart/publication.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 An actual offline native provider result from thinking-only EOF without a terminal completion is proven red through the session boundary, then triggers the existing retry and recovered second response after the fix.
- [x] #2 Valid terminal empty/thinking/tool replies and normal EOF/error/cancel controls retain correct outcomes; incomplete tool calls cannot execute as successful completion, and usage/error precedence are preserved.
- [x] #3 Modified provider and session focused suites plus required checks pass on the exact isolated .0 candidate; held-open DONE and missing-terminal regressions remain distinct and share one coordinated provider writer.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Use the direct isolated exact 33fe25948315baf8b238be48d6886f73fc078844 source checkout and the same sole completions writer as PAPI-73. Preserve docs/product-contract.md and the parent review hold; primary .backlog remains the authoritative task context.
2. Reproduce native reasoning_content plus null finish_reason followed by EOF in the existing provider and faux AgentSession retry suites. Prove RED at the actual provider-to-session boundary: no retry on the old false-success result, rather than a hand-authored error mock.
3. Track request-local protocol completion: an explicit selected-choice finish_reason or a complete SSE DONE observed through the supported transport wrapper. On bare EOF with neither, emit the existing error/stream-failure shape with stream_drop diagnostic before normal terminal block publication. Preserve partial content and existing cancellation/provider-error precedence. Use the existing session retry policy unchanged, without a new retry framework.
4. Prove GREEN: recovered second response through existing retry, bounded persistent-drop exhaustion, and no execution of incomplete tools. Cover valid empty/thinking/tool terminal replies, partial text/tool EOF, normal text, usage after finish, abort and explicit provider errors. Use offline port-0 HTTP/faux-provider fixtures, concrete event gates and finally cleanup; timers only bound failure.
5. Run each modified provider/session suite directly and with multiple shuffle seeds, npm run check with full output and npm run check:test-policy. Add AI changelog coverage, preserve separate PAPI-73/PAPI-75 regression evidence, commit/push only owned source/tests/fragment paths on fix/pi-papi-73-75-stream-terminal, and stop for parent review without Done/merge/release/install/activation/restart.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Root accepted AC1-3 retrospectively for candidate b8956d072b5a7b30bcbdf4f52792b15ec63fae6c integrated via 8119ff0ed07e0dda1fba42786f5857046f821a49, after reviewing the complete task, retained initial/revision reports, coordinator semantic acceptance at 2026-12-06T18:45:54.585Z, independent review CLEAR and published integration evidence. Actual native incomplete thinking EOF was proven red through the faux AgentSession boundary, then the existing typed stream_drop error/retry path recovered; persistent exhaustion and incomplete-tool nonexecution controls remain distinct. Valid terminal replies, usage, error/cancellation and event ordering controls support the accepted outcome. Historical reports record revised provider 89/session 73 tests, seeds 73/75 and required checks; maintenance did not rerun them. PAPI-73 held-open DONE is a separate completed-terminal case using the same coordinated provider writer. This closes the source task, not current 0.10.1 whole qualification, release publication or runtime activation.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Completed the reviewed incomplete-stream error/retry correction at b8956d072b5a7b30bcbdf4f52792b15ec63fae6c, integrated via 8119ff0ed07e0dda1fba42786f5857046f821a49. Root accepted all three ACs from retained actual-native session recovery, exhaustion, incomplete-tool and compatibility evidence. Held-open DONE remains distinct under PAPI-73; no tests rerun or whole-release qualification claimed.
<!-- SECTION:FINAL_SUMMARY:END -->
