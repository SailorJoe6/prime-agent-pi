---
id: PAPI-73
title: Finish terminal SSE completions without waiting for body EOF
status: In Design
assignee: []
created_date: '2026-12-06T17:12:00Z'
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
- [ ] #1 A disposable local HTTP fixture with complete SSE DONE and held-open body is proven red before the fix and settles correctly afterward without dropping preceding content/tool/usage packets.
- [ ] #2 Normal terminal/EOF, cancellation/error precedence, chunked marker framing and response-body/socket cleanup are covered at the observable provider boundary without live APIs or credentials.
- [ ] #3 Modified focused tests, ordering repetitions where relevant and required checks pass on the exact isolated .0 candidate; distinct EOF-without-terminal behavior is not silently accepted or confused with this task.
<!-- AC:END -->
