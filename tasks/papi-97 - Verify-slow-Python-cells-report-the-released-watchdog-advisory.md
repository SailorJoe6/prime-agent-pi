---
id: PAPI-97
title: Verify slow Python cells report the released watchdog advisory
status: Done
assignee: []
created_date: '2026-12-07T17:11:00Z'
updated_date: '2026-12-09T19:54:00Z'
labels: []
milestone: m-2
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.2
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/ea9d9602ec0938d9e454e8963107cd85af1565c6/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/f07099812c4a025c68b35218d25df870bf0d67f3
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/tools/ipython.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/kernel/repl-manager.ts
  - PAPI-27
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 97000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable v0.10.2 #3691, f07099812c4a025c68b35218d25df870bf0d67f3. At Pi e5c4410a, full ipython.ts, kernel/repl-manager.ts and settings-manager.ts inspection found no pythonCellTimeoutMs or advisory watchdog path; a focused source census across coding-agent/src and prime-agent-runtime/src found no setting/advisory references. Public ipython dispatch calls m.execute with signal/stream callbacks and no cell timeout. Repl manager has internal bounded state-operation/repair timeouts, not a warn-only successful-cell result contract. PAPI-27 remains m-3 In Design and explicitly supersedes the .2 advisory with interrupting behavior; its future scope is NOT evidence of .2 closure. No runtime probe was run.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A deterministic offline supported daemon-cell fixture establishes whether a cell exceeding the released advisory bound returns its normal result plus actionable stderr guidance toward bash/smaller Python cells.
- [x] #2 Record current default/configuration/disabled behavior and the released daemonless boundary; distinguish an internal transport timeout or interrupt from the warn-only advisory outcome.
- [x] #3 If missing behavior is reproduced, publish its m-2 repair scope or an explicitly approved compatible superseding delivery before implementation; retain PAPI-27 mixed history and do not claim future .3 work is already .2 parity.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Use v0.10.2 #3691 (f07099812c4a025c68b35218d25df870bf0d67f3) as the reference: successful daemon-backed user cells that exceed their execution budget append actionable guidance to stderr at completion and retain the ordinary result and namespace changes. The released default is 60,000 ms, a positive pythonCellTimeoutMs overrides it, zero disables it, and daemonless sessions do not arm it. Startup, queue wait and internal maintenance are not user-cell execution time.
2. Once separately authorized, exercise Pi’s supported daemon session through the public ipython tool in a disposable offline fixture using a faux provider and a real Python kernel. Use a concrete cell-start signal and controlled completion, with a controllable host clock where available; measure cell time separately from startup/queue time and set the independent failure deadline beyond the exercised budget. Compare no setting (short and over the released default), an explicit positive override (under and over), and zero (same over-budget workload); if the default case cannot be driven deterministically, record the limitation rather than infer parity from the override. Capture the terminal tool result and stderr, including user stderr plus actionable bash()/smaller-cell guidance when expected. Read back a sentinel in a follow-up cell to show the original cell committed state and did not restart the kernel. Check the same workload in a supported daemonless route if available; otherwise record the released boundary and any Pi route limitation explicitly.
3. Retain the source revision, fixture route, settings, measured timing and raw outcomes. An ordinary traceback, a transport timeout, an interrupt or a Python owner-watchdog exit is not the released successful-cell advisory. If the evidence establishes a missing behavior, record the narrow m-2 repair scope (daemon-only settings and successful-result stderr guidance) or obtain a separate decision on a compatible superseding delivery before code work. Preserve existing settings, state and public Pi interfaces. Leave PAPI-27’s hold and mixed history unchanged; interruption is not v0.10.2 parity.
<!-- SECTION:PLAN:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Spike completed; missing watchdog advisory remains unfixed. At Pi 8701e1931a20e71ee2f9c86e3de489efb270054a (tree 48c77b85659a246cb4c7e70255a4a35dfbded9bd), a network-denied faux-provider fixture used the in-process production AgentDaemon command handler and built-in public ipython with an independent Python kernel. The unset-setting cell ran 61.250 s (61,253 ms kernel duration), and the cell with a 400 ms setting ran 1.150 s (1,151 ms kernel duration). Both returned the expected value and only user stderr; both preserved the sentinel and the same kernel PID. All four execution fixture cases passed. Zero and under-budget cases are controls, not proof that Pi recognizes the setting. Root and an independent reviewer inspected the evidence without rerunning it. The released daemonless boundary was verified from upstream source only. No socket transport or Pi daemonless probe, live calls, production changes, or parity claim. Evidence: /Users/jlanders/.prime/agent/session-artifacts/01a20f77-07d4-756a-a66f-a73feeea8125/papi97-watchdog-advisory/evidence.json (SHA-256 1c4f2695360988cb5c821e12bd8ac673c0f783a1766a89ae6073a55877fc403d).

Published m-2 follow-up scope, not implementation authority: Wire the released pythonCellTimeoutMs default (60000), positive override and zero disable through daemon-backed sessions to successful public ipython user-cell completion only. Measure execution from dispatch to completion, excluding startup, queue and maintenance. Append actionable stderr pointing shell work to bash() and suggesting smaller Python cells while retaining user stderr, result and state. Keep daemonless, errors, transport deadlines, interrupts, and owner-watchdog behavior unchanged. Verify in existing tests; no production work without separately published approved scope, no PAPI-27 change.
<!-- SECTION:FINAL_SUMMARY:END -->
