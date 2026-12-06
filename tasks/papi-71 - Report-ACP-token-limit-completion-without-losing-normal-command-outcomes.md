---
id: PAPI-71
title: Report ACP token-limit completion without losing normal command outcomes
status: In Design
assignee: []
created_date: '2026-12-06T16:58:00Z'
labels: []
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/pull/3363
  - https://github.com/PrimeIntellect-ai/prime-agent/pull/3367
documentation:
  - docs/product-contract.md
priority: high
type: bug
ordinal: 71000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
## Outcome
Report ACP max_tokens when a completed prompt ends with an assistant reply truncated by its token limit, rather than reporting end_turn.

## Released .0 defect and reproduction
Upstream v0.10.0 includes the fix in #3363/#3367 (commit 9981e925; resolve full provenance before implementation). Exact Pi source169f689b6e147b66cd84ddc911907d4c29b3ccf3 omits the behavior; bounded repaird33d0444e5889310ce6119f0073adee593af265e does not alter the ACP source. An isolated regression through the real ACP NDJSON client/harness and faux provider emits final assistant stopReason:length yet receives stopReason:end_turn. It must receive max_tokens. A following /compact correctly receives end_turn; do not leak a stale truncation status across prompts. Reproduction and output: /tmp/papi-1-released-fix-audit-20261205/acp-v0.10.0-red-output.txt and v0.10.0-first-report.md; test was added only to isolated archive acp-features.test.ts, not shared source.

## Scope and constraints
Adapt the smallest final-assistant stop-reason propagation needed at the supported ACP process boundary. Preserve cancellation, error, tool and normal completion outcomes and subsequent command behavior. No new protocol redesign, provider calls, credentials or dependencies. Keep existing ACP and daemon compatibility and public v0.9.8 extensibility, Python-first, Orca and Prime Claw behavior under docs/product-contract.md. Use the existing source module regression suite; retain red-before-fix and green-after-fix process-boundary evidence, run modified tests directly and required checks. This is a finite v0.10.0 applicable-fix repair, not PAPI-37/38's v0.10.4 capabilities or PAPI-39's v0.10.2 failure classification. No live runtime operation, installation, restart or release publication. Isolate implementation on the exact .0 release lineage; do not sweep later parity main into the release.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A real ACP NDJSON process with a credential-free faux provider returns max_tokens for a final assistant reply stopped by length, with a regression proven red without the fix.
- [ ] #2 Normal completion and a following non-provider command such as /compact still return end_turn; existing cancel/error/tool outcomes stay correct with no stale stop reason crossing requests.
- [ ] #3 Focused modified suites and required checks pass on the exact isolated .0 repair candidate, with immutable upstream provenance and explicit compatibility evidence/limits recorded.
<!-- AC:END -->
