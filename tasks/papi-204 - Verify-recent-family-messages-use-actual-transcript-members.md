---
id: PAPI-204
title: Verify recent family messages use actual transcript members
status: Done
assignee: []
created_date: '2026-12-07T17:27:00Z'
updated_date: '2026-12-11T16:12:00Z'
labels: []
milestone: m-3
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.3
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/efb25e2be62507f8a13a157545d031da213abac9/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/680c7475be643b9e19d1d4450c798a8f7356a5e3
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/agent-observe.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/agent-session.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/modes/daemon/daemon-mode.ts
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 204000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable v0.10.3. Outcome: agent_observe.recent_messages reads authorized member messages instead of reconstructing them from roster previews when no live worker holds the member. Pi analogue at e5c4410a5555fec75e1410d86511af48abe0cbdc: packages/coding-agent/src/core/agent-observe.ts, packages/coding-agent/src/core/agent-session.ts, packages/coding-agent/src/modes/daemon/daemon-mode.ts. Evidence limit: PAPI-22 adds paged transcripts; the existing recentMessages controller is a distinct route, and full saved/live delegation was not traced. Read-only intake; no reproduction/test execution or confirmed Pi defect is claimed. Preserve documented extensibility, Python callers, state, selected provider/account and existing live task ownership.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 agent_observe.recent_messages reads authorized member messages instead of reconstructing them from roster previews when no live worker holds the member.
- [x] #2 A saved/passive family member with multiple distinct messages returns actual recent rows, not repeated previews; live, compacted and unrelated-member isolation controls remain valid.
- [x] #3 Record exact source/fixture evidence and classify already safe, architecture-specific N/A, or demonstrated defect with finite separately reviewable repair scope; do not implement based on source resemblance alone.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. In the existing daemon-mode test suite, call the real daemon AgentObserveController.recentMessages against synthetic family sessions. Use a saved/passive authorized member with distinct transcript rows and a misleading roster preview. Verify the returned rows, order and limits come from stored messages, and record whether the read creates or wakes a runtime. Exercise resident, compacted (including its summary), and out-of-family controls on synthetic data only.
2. Use existing passive-session fixtures and private temporary paths. Observe real transcript projection and runtime creation, not mocked message results. Compare the upstream no-wake behavior separately from whether Pi returns accurate messages; do not substitute the neighboring sessionMessages route. Demonstrate assertion sensitivity for tests retained, then run the affected suite directly, focused ordering seeds, policy and full check in an admitted offline checkout. Stop at the first unexpected failure.
3. Record exact evidence and classify already safe, architecture-specific N/A, or demonstrated defect. Existing source suggests the recentMessages route hydrates a passive target, unlike the separate read-only transcript route, but this is not execution evidence. If confirmed, propose only narrowly scoped follow-up repair outside this spike. Preserve authorization and do not access real transcripts or providers.
<!-- SECTION:PLAN:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Verified that authorized recent_messages reads return distinct stored transcript rows in order for synthetic passive and resident family members, including the compaction summary and the requested tail limit. The controller rejected the out-of-reach target without creating a runtime. Each authorized passive read created one fixture runtime; this verifies the stored-row behavior, not upstream no-wake parity. Repeating the final preview made both negative controls fail, and production bytes were restored exactly. All 144 daemon tests passed; seeds 17 and 83 each passed both focused cases. Test policy and the full repository check passed. Only the verification tests were committed and published to main at 211e6aa738903e10100366bbed6cd18012b89c78. No production repair, live worker, kernel, provider, or release qualification is claimed.
<!-- SECTION:FINAL_SUMMARY:END -->
