---
id: PAPI-73
title: Finish terminal SSE completions without waiting for body EOF
status: Done
assignee: []
created_date: '2026-12-06T17:12:00Z'
updated_date: '2026-12-07T15:46:00Z'
labels: []
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/pull/3361
documentation:
  - docs/product-contract.md
priority: high
type: bug
ordinal: 73000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
## Outcome
Finish an OpenAI-compatible streamed completion when its terminal SSE [DONE] marker arrives, even if the HTTP server keeps the response body open.

## Released .0 reproduction
Upstream #3361 (ebc07508dd6493f387a30dcdf5297192418f551b) first ships in v0.10.0. At the exact Pi v0.10.0 source lineage169f689b+d33d0444/current33fe2594, an offline local HTTP fixture emits text, finish_reason:stop and [DONE] but holds the body open. The completion does not settle; the 1.5s failure-only deadline expires and fixture abort is needed. Pinned OpenAI SDK6.47.0 continues reading body after DONE; Pi waits its for-await. Evidence /tmp/papi-1-released-fix-audit-20261205/provider-sse-probe-output.json and provider-sse-probe.mts. This is distinct from split UTF8, which passed, and from incomplete EOF/session retry, not yet established by this probe.

## Scope and limits
Implement the smallest supported terminal-marker handling at the actual provider/transport boundary. Preserve preceding text/tool/usage packets, including usage that legitimately arrives after finish_reason and before DONE; do not solve the hang by breaking early on finish_reason and dropping usage. Preserve cancellation, error/partial-content outcomes, resource close behavior and configurable endpoints. Inspect installed SDK types and supported interfaces rather than guessing; no arbitrary dependency downgrade, private global monkeypatch, provider-specific broad rewrite or timeout inflation. Use deterministic disposable local HTTP/process fixtures and concrete event readiness; timer may only bound failure. Every response body, socket and server must be cleaned up in finally. No live provider calls or credentials. Prove held-open-DONE red/green and no lost usage, normal EOF and cancellation/cleanup controls in existing module suite; run modified tests directly and required checks under docs/product-contract.md. Isolate on exact .0 release lineage, not newer parity main. Parent retains independent review/merge/release; no install/activation/restart/publication authority.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A disposable local HTTP fixture with complete SSE DONE and held-open body is proven red before the fix and settles correctly afterward without dropping preceding content/tool/usage packets.
- [x] #2 Normal terminal/EOF, cancellation/error precedence, chunked marker framing and response-body/socket cleanup are covered at the observable provider boundary without live APIs or credentials.
- [x] #3 Modified focused tests, ordering repetitions where relevant and required checks pass on the exact isolated .0 candidate; distinct EOF-without-terminal behavior is not silently accepted or confused with this task.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. In the direct isolated checkout at 33fe25948315baf8b238be48d6886f73fc078844, inspect the full completions provider, existing provider tests and installed OpenAI 6.47.0 public transport types. Keep docs/product-contract.md compatibility and the parent review hold.
2. Extend the existing provider suite with a deterministic port-0 HTTP SSE fixture. Prove held-open DONE fails before the fix; include finish_reason then usage then DONE and content/tool preservation. Use concrete readiness events and finally cleanup; deadlines only bound failure.
3. Implement terminal-marker handling at the completions transport boundary through supported interfaces. Proposed approach: a local custom-fetch response wrapper that forwards bytes through a complete SSE DONE event, then closes/cancels the source without stopping at finish_reason. Preserve non-SSE/errors, configurable endpoints, cancellation, partial output and SDK parsing; use bounded framing state. Reconsider this technique if supported SDK evidence suggests a smaller solution.
4. Prove green and negative controls for chunked LF/CRLF framing, UTF8, literal marker text inside JSON, normal EOF, error/cancellation precedence and body/socket cleanup. Keep unfinished EOF classification distinct for PAPI-75; do not synthesize success.
5. Run every modified test directly and with multiple shuffle seeds for ordering changes, npm run check with full output, and npm run check:test-policy. Add an AI changelog fragment. Commit/push only owned provider/tests/fragment files on fix/pi-papi-73-75-stream-terminal; record exact evidence in this task and stop for parent review, without Done/merge/release/install/activation/restart.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Root accepted AC1-3 retrospectively for integrated candidate b8956d072b5a7b30bcbdf4f52792b15ec63fae6c via 8119ff0ed07e0dda1fba42786f5857046f821a49, after reviewing the complete task, retained initial/revision reports, coordinator semantic acceptance at 2026-12-06T18:45:54.585Z, independent review CLEAR and published integration evidence. The real offline held-open DONE regression and preceding text/tool/usage preservation, SDK-compatible MIME/BOM/framing/event-order and cancellation/error/body cleanup controls support the accepted source outcome. Historical reports record revised provider 89/session 73 tests, seeds 73/75 and required checks; maintenance did not rerun them. Held-open DONE is distinct from PAPI-75 missing-terminal EOF/retry. This closes the source task, not current 0.10.1 whole qualification, release publication or runtime activation.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Completed the reviewed held-open DONE stream correction at b8956d072b5a7b30bcbdf4f52792b15ec63fae6c, integrated via 8119ff0ed07e0dda1fba42786f5857046f821a49. Root accepted all three ACs from retained provider/session regression, compatibility and integration evidence. PAPI-75 incomplete EOF remains distinct; no tests rerun or whole-release qualification claimed.
<!-- SECTION:FINAL_SUMMARY:END -->
