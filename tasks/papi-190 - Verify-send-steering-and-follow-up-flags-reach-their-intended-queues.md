---
id: PAPI-190
title: Verify send steering and follow-up flags reach their intended queues
status: In Planning
assignee: []
created_date: '2026-12-07T17:27:00Z'
updated_date: '2026-12-09T10:34:00Z'
labels: []
milestone: m-3
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.3
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/efb25e2be62507f8a13a157545d031da213abac9/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/840c2b9428aca2d7a3eb0062565d71649f28fa06
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/cli/daemon-command.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/modes/daemon/daemon-supervisor.ts
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 190000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable v0.10.3. Outcome: The advertised send flags select busy-turn steering versus after-turn follow-up, preserving the documented default. Pi analogue at e5c4410a5555fec75e1410d86511af48abe0cbdc: packages/coding-agent/src/cli/daemon-command.ts, packages/coding-agent/src/modes/daemon/daemon-supervisor.ts. Evidence limit: No current CLI parser→daemon queue readback was inspected; help text is not behavior evidence. Read-only intake; no reproduction/test execution or confirmed Pi defect is claimed. Preserve documented extensibility, Python callers, state, selected provider/account and existing live task ownership.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The advertised send flags select busy-turn steering versus after-turn follow-up, preserving the documented default.
- [ ] #2 Drive offline CLI admission to a busy faux session and observe exact delivery ordering for default, --steer and --follow-up, including invalid/conflicting flag handling.
- [ ] #3 Record exact source/fixture evidence and classify already safe, architecture-specific N/A, or demonstrated defect with finite separately reviewable repair scope; do not implement based on source resemblance alone.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Anchor expected behavior to released upstream v0.10.3 (`efb25e2be62507f8a13a157545d031da213abac9`, includes #3848 `840c2b9428aca2d7a3eb0062565d71649f28fa06`) and the exact Pi baseline. The released parser omits mode by default, sets explicit steer/follow-up and uses the last mode flag when both appear before literal text. Distinguish source observations from runtime evidence.
2. In a fresh direct feature worktree, exercise the supported Pi CLI send path through a disposable local daemon boundary and a busy faux session. Use event barriers and observe the queue and turn order: omitted and explicit steer enter the busy turn at its steering boundary; follow-up first appears after that turn. Cover ordinary send and `--from` routing, invalid options, both orders of competing flags, `--` and `--message` literals. Record exact baseline/diff, commands, failures and passing controls; classify each relevant behavior as already safe, architecture-specific N/A or a demonstrated gap. Never use live sessions or provider traffic.
3. Only for a demonstrated gap, make the smallest separately reviewable repair. Prefer the existing optional mode field and queue admission over new endpoints or queue logic. Check both supervisor routes and worker admission; preserve current authorization, pause/receipts, omitted-mode wire behavior and existing `agent_message`/Python semantics. If the old daemon or worker ignores a mode, use negotiated support for behavior it cannot honor, with a clear pre-delivery refusal rather than silent steering or retry. Apply the project protocol/schema rules to actual wire changes only; verify relevant old-client/new-daemon and new-client/old-daemon paths.
4. Rerun focused CLI, routing, queue and compatibility tests with deterministic offline fixtures and shuffled ordering checks, and `npm run check` if code changes. Document visible behavior if repaired. Record the finite evidence against the acceptance criteria and obtain independent review of the exact pushed candidate before source integration. No release or activation.
<!-- SECTION:PLAN:END -->
