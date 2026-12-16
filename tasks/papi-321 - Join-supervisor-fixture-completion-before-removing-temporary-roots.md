---
id: PAPI-321
title: Join supervisor fixture completion before removing temporary roots
status: In Planning
assignee: []
created_date: '2026-12-16T14:11:00Z'
updated_date: '2026-12-16T14:25:00Z'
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

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
## Authority and prerequisites
Planning is approved for this exact task. Joe subsequently approved STANDARD task-local preparation only and ceilings of task 4294967296 bytes (4 GiB), shared source 10737418240 (10 GiB), tooling 3758096384 (3.5 GiB), with controls and host reserve each 134217728 unchanged. The earlier 2.5 GiB figures in the Description record the prior decision, not a new allowance or task reset. All historic reservations and both old/new review holds remain charged. Full once-held Standard Route 1 forecasts are task 4082949448, source 10565545440, tooling 3704641352, controls 125601280, subject to positive fresh drift and simultaneous peak accounting. Preparation permission does not establish import readiness or authorize implementation, tests, Ready/main/Done, or activation.
Prepare only the positively owned checkout's ordinary prime-agent-runtime/.kernel-venv with the existing supported bootstrap-cli, owned uv, DEFAULT managed Python 3.11, current local runtime source plus dill and all twelve default extras. Use the approved setup-only derivative seal and isolated task-owned Python/cache/download/build/scratch roots, a fixed enforced seven-day package cutoff, and exact artifact/dependency/source evidence. Preserve pyproject, uv.lock, bootstrap, fixtures, original seal and foreign state. No alternate interpreter, old .venv augmentation, marker forgery, symlink, shared environment or uncovered scientific/native source build. Stop on a real failed operation, missing compatible wheel, uncovered permission/capacity need or source drift; report it without blind retries. The previous owned 3.12 readiness-expression PASS and requests import failure leave the remaining eleven imports untested; they do not prove the new pinned environment ready. Root must separately admit implementation after actual full prerequisite readiness and plan review.

## Fixture-only implementation after that separate admission
1. Change only packages/coding-agent/test/daemon-supervisor-process.test.ts. Launch the real Node supervisor with the installed supported tsx loader rather than using the tsx CLI launcher's lifetime as the supervisor lifetime. Establish error/close observation at spawn, retain diagnostics, and keep one owned completion promise that cannot miss early termination. Use close, not exit alone, to join the direct child's stdio/completion. Keep normal pinned CI preparation and unconditional beforeAll; no required alternate-interpreter binding.
2. Make the same-file cleanup path await successful shutdown acknowledgement followed by actual owned process/write completion before removing roots. Preserve the two real PAPI-25 live/completed-while-disconnected recovery outcomes and their intentional stop/start points. Register fixture-owned workers and other writers while their identity is available; join them or their concrete completion signals before dropping ownership. A launcher signal, socket disappearance, successful ACK or exit-only observation is not an all-writer proof. Unexpected shutdown/cleanup errors must remain visible; distinguish already-observed completion from an unproved “already gone” catch. Ensure finally releases event gates and closes clients, watchers, servers, sockets and children even when the main assertion fails. Keep roots owned until all relevant joins finish. Use minimal local factoring rather than a lifecycle framework or production shutdown change.
3. Add one same-suite regression through that real cleanup path: a real owned child acknowledges shutdown but holds its final filesystem write behind an explicit parent/child event. Start cleanup while held, release the write by the event, and prove that the actual final file write and child close precede root deletion. Assert the real filesystem/process boundary, not a mock's own result or a flag that merely restates the helper's steps. Use unique temporary roots, port 0 where sockets are needed, event-based completion and deterministic finally cleanup; timers only bound failure. Temporarily remove the completion join and retain a meaningful failing filesystem/process result, then restore the join and run the focused case successfully. If the mutation still passes, correct or remove that ineffective regression before proceeding.
4. Preserve every failed attempt. After the restored focused pass, run the complete modified file directly and then complete-file shuffle seeds 17 and 83, stopping on the first failure. From packages/coding-agent use npx tsx ../../node_modules/vitest/dist/cli.js --run test/daemon-supervisor-process.test.ts, adding the supported shuffle options for the seeded runs. Do not filter away unconditional setup or replace full coverage with a small repeated subset. Run full npm run check and npm run check:test-policy from the owned repository root and retain full output; normal hooks remain required. No skips, retry-to-green, readiness sleeps/polls, timeout-increase fix or blanket teardown retry as a substitute for completion joins. The carried forecast already reserves three full 64 MiB runs, two focused 4 MiB runs including setup, native/source Git 8 MiB, prerequisite check 1 MiB and a new read-only independent review 32 MiB; the end-to-end control 8 MiB is held once, not per phase.
5. Under its separately admitted review/publication lifecycle, review the exact fixture-only candidate and retained mutation/direct/shuffle/check evidence independently using the existing 32 MiB review forecast. Keep code/test failures and platform limits explicit. Publish coherent native implementation evidence only when authorized; no claim of CI/artifact qualification, product state-loss repair, P197/P25 reopening, parity denominator change or stable release follows from local readiness. No product documentation change or changelog fragment is needed for this test-only repair. Follow docs/product-contract.md and Joe's revised order: qualify/publish v0.10.3.5 first without waiving its original four items or qualification; older watcher backfill after that release, then v0.10.0 through v0.10.4 in order before v0.10.4.5.
<!-- SECTION:PLAN:END -->
