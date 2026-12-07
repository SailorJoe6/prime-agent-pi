---
id: PAPI-97
title: Verify slow Python cells report the released watchdog advisory
status: In Design
assignee: []
created_date: '2026-12-07T17:11:00Z'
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
- [ ] #1 A deterministic offline supported daemon-cell fixture establishes whether a cell exceeding the released advisory bound returns its normal result plus actionable stderr guidance toward bash/smaller Python cells.
- [ ] #2 Record current default/configuration/disabled behavior and the released daemonless boundary; distinguish an internal transport timeout or interrupt from the warn-only advisory outcome.
- [ ] #3 If missing behavior is reproduced, publish its m-2 repair scope or an explicitly approved compatible superseding delivery before implementation; retain PAPI-27 mixed history and do not claim future .3 work is already .2 parity.
<!-- AC:END -->
