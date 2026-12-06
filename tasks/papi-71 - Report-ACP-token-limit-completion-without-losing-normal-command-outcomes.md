---
id: PAPI-71
title: Report ACP token-limit completion without losing normal command outcomes
status: In Planning
assignee: []
created_date: '2026-12-06T16:58:00Z'
updated_date: '2026-12-06T17:03:00Z'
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

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Work directly in isolated /Users/jlanders/worktrees/prime-agent/pi-papi-71-acp-token-limit on fix/pi-papi-71-acp-token-limit, based exactly on 33fe25948315baf8b238be48d6886f73fc078844. Confirm no same-task Episode; publish In Progress before code edits.
2. Add a PAPI-71 regression to existing test/suite/acp-features.test.ts using its real ACP NDJSON connection, AgentSession harness and faux provider. Prove final assistant length returns max_tokens, following /compact and a normal reply return end_turn; retain red evidence on unmodified behavior.
3. Adapt upstream 9981e925012f14af5073fc44492748414349994f (#3363/#3367) with the smallest per-prompt final-assistant stop mapping. Reuse existing turn-boundary protection against stale/rebuilt transcripts. Preserve cancellation, error handling, tool-loop final outcomes and autonomous limit precedence. This is backward-compatible correction of an existing ACP enum value; no daemon command/event/response shape changes or protocol redesign.
4. Run modified test files directly, existing relevant ACP suites and multiple shuffle seeds for state/order coverage, npm run check and npm run check:test-policy. Preserve every failed attempt. Add coding-agent changelog fragment; no dependency changes or live provider/runtime work.
5. Commit only intended code/test/changelog paths and push own branch. Record exact candidate, upstream provenance, red/green and compatibility evidence/limits in this task. Keep In Progress/Ready for Merge under review hold; parent owns independent review acceptance, merge and release, and no Done until accepted.
<!-- SECTION:PLAN:END -->
