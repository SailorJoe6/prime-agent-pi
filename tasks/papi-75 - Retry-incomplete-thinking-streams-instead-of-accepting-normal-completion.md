---
id: PAPI-75
title: Retry incomplete thinking streams instead of accepting normal completion
status: In Design
assignee: []
created_date: '2026-12-06T17:12:00Z'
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
- [ ] #1 An actual offline native provider result from thinking-only EOF without a terminal completion is proven red through the session boundary, then triggers the existing retry and recovered second response after the fix.
- [ ] #2 Valid terminal empty/thinking/tool replies and normal EOF/error/cancel controls retain correct outcomes; incomplete tool calls cannot execute as successful completion, and usage/error precedence are preserved.
- [ ] #3 Modified provider and session focused suites plus required checks pass on the exact isolated .0 candidate; held-open DONE and missing-terminal regressions remain distinct and share one coordinated provider writer.
<!-- AC:END -->
