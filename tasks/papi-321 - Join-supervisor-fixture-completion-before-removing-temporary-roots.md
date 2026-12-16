---
id: PAPI-321
title: Join supervisor fixture completion before removing temporary roots
status: In Design
assignee: []
created_date: '2026-12-16T14:11:00Z'
labels: []
dependencies: []
references:
  - https://github.com/SailorJoe6/prime-agent-pi/actions/runs/49769316128
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/actions/runs/49769316128/job/153323820898
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/commit/00494910dc2ca8ab501a14434450f3b6c0c4bd2c
  - PAPI-197
  - PAPI-25
documentation:
  - docs/product-contract.md
  - packages/coding-agent/test/daemon-supervisor-process.test.ts
ordinal: 321000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
## Outcome
Make the existing daemon supervisor process fixtures retain their temporary filesystem roots until all fixture-owned processes and writes have actually completed. Keep both PAPI-25 persistent-shell recovery outcomes covered. This is a separate CI qualification follow-up, not a reopening of PAPI-197 or PAPI-25 and not a new item in the original 36-item upstream parity milestone (32 remain completed).

## Evidence and limits
Normal CI run 49769316128 on main 00494910dc2ca8ab501a14434450f3b6c0c4bd2c failed in kernel job 153323820898: daemon-supervisor-process.test.ts afterEach rmSync raised ENOTEMPTY for the fixture agent directory in the PAPI-25 live daemon stop/start recovery case. The kernel job reported 1 failed and 35 passed. Inspection found missing process/write-completion joins: launch wrappers can differ from actual supervisor processes; shutdown acknowledges before asynchronous completion; fixture shutdown failures are suppressed, followed by launcher termination and exit-only waiting before root removal. These observations justify fixture-lifetime repair. The exact residual writer/interleaving, product state loss, and a PAPI-197 regression are NOT established.

## Scope and behavior
Change only packages/coding-agent/test/daemon-supervisor-process.test.ts. Use the actual Node process with the installed supported tsx loader rather than depending on an intermediate launcher lifetime. Observe child error and actual close completion from spawn. After a successful shutdown acknowledgement, join actual owned completion before removing the fixture root; an acknowledgement alone is not completion. Surface shutdown/cleanup failures instead of suppressing them, and retain ownership until the corresponding process is joined. Preserve both real PAPI-25 recovery cases and deterministic finally cleanup. Minimal same-file factoring is permitted to exercise the real cleanup path; no generic lifecycle framework or new production shutdown API is requested.

Add one observable held-writer regression in this existing suite. A real fixture-owned child acknowledges shutdown while its final filesystem write remains event-held. Root deletion must wait until that write is released and the actual child has closed. Temporarily remove the completion join to prove a meaningful failure, restore it, and retain both results. Do not substitute a mock asserting its own return value. Use unique temporary paths, port 0 where sockets are involved, concrete event completion rather than sleep/poll readiness, and finally resource closure.

## Prerequisite and resource boundary
The sole authorized offline import check used the exact already-owned CPython 3.12.11 project interpreter (SHA256 d049fa6d31f8075e3fcb76517ddaaa666fc2344768d6e7698d3263f79b49db8f). The existing current-RLM readiness expression passed against this checkout; the first default bootstrap import requests failed with ModuleNotFoundError, exit 1. The remaining eleven default imports were untested in that process. This is a local environment prerequisite failure, not a product defect or permission to install requests alone. The ordinary fixture-pinned prime-agent-runtime/.kernel-venv is absent. Keep normal pinned CI preparation and unconditional beforeAll/test behavior; changing interpreter binding is not required if legitimately preparing that owned pinned environment is smaller. Do not skip setup under a focused name filter or use an unrelated prepared interpreter.

Before any setup or implementation, review one complete static dependency/preparation, permissions, and whole-capacity proposal. Joe approved only a finite carried-task limit of 2684354560 bytes (2.5 GiB), not a reset of historic reservations. Current full future baseline: task 2505891144; source 8988487136/8992587776; tooling 2127583048/2147483648; controls 125601280/134217728 with the full end-to-end 8 MiB held once; host reserve 134217728. All old full unused/high-water/missing-root and review holds remain. The forecast already includes three full-file 64 MiB runs, two focused 4 MiB runs including unconditional setup, native/source-Git 8 MiB, a NEW independent-review 32 MiB, and the prior import-only check 1 MiB. The remaining aggregate source headroom does not authorize a new environment or packages. Additional setup growth and required permissions remain unadmitted; no deletion, packing, reuse credits, old-review borrowing, profile widening, network/install/fallback, symlink, or old-resource cleanup is authorized.

## Validation and non-goals
After separate readiness and implementation authority: meaningful missing-join RED and restored focused pass; direct full modified file; complete full-file shuffle seeds 17 and 83, stopping on the first failure; full npm run check, npm run check:test-policy, normal hooks, and independent review of the exact candidate and retained evidence. Preserve all failures; no retries-to-green, test skips, fixed sleep/poll readiness, or larger timeout as a fix. Do not reduce the full-file or unconditional setup coverage to claim capacity. Normal reviewed publication/lifecycle follows only its own authority.

No production shutdown/reentrancy changes, new state-loss/crash guarantee, API/framework, new parity denominator, CI rerun/admin operation, release/activation, host repair, or cleanup of old Episodes/resources. This In Design specification authorizes review only, not planning, implementation, dependency preparation, or runtime execution. Follow the standing docs/product-contract.md.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Existing process fixtures observe actual Node/installed-tsx child error and close from spawn; successful shutdown acknowledgement is followed by actual fixture-owned completion before temporary-root removal, with failures surfaced and ownership retained until joined.
- [ ] #2 Both existing PAPI-25 persistent-shell recovery outcomes remain exercised through real supervisor processes; ordinary pinned CI bootstrap and unconditional tests/setup remain intact without introducing a required alternate-interpreter binding.
- [ ] #3 A real event-held final writer makes premature root deletion observable in the existing suite; a temporary missing-join mutation fails at that filesystem/process boundary and the restored focused case passes, with deterministic finally cleanup.
- [ ] #4 After separately approved prerequisites and implementation, retain direct full-file results and full shuffle seeds 17/83, full repository checks/test policy/normal hooks, and independent exact-candidate review; no skips, sleep/poll readiness, increased-timeout fix, or retry-to-green.
- [ ] #5 Before execution, resolve the recorded requests failure and remaining unknown imports through one reviewed complete preparation/permissions/whole-capacity decision under all carried holds and existing caps; no environment install/fallback or additional resource authority is inferred from this specification or the 2.5 GiB exception.
<!-- AC:END -->
