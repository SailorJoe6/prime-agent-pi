---
id: PAPI-315
title: Report a non-interrupting advisory for slow daemon Python cells
status: In Progress
assignee: []
created_date: '2026-12-09T20:04:00Z'
updated_date: '2026-12-09T20:23:00Z'
labels: []
milestone: m-2
dependencies: []
references:
  - PAPI-97
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.2
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/f07099812c4a025c68b35218d25df870bf0d67f3
  - >-
    /Users/jlanders/.prime/agent/session-artifacts/01a20f77-07d4-756a-a66f-a73feeea8125/papi97-watchdog-advisory/evidence.json
documentation:
  - docs/product-contract.md
type: bug
ordinal: 315000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream: v0.10.2 #3691 (f07099812c4a025c68b35218d25df870bf0d67f3). PAPI-97 verified the gap on Pi 8701e1931a20e71ee2f9c86e3de489efb270054a: the offline production daemon handler and public ipython tool returned normal results, user stderr and retained namespace state with no advisory after 61.250 s with no setting and 1.150 s with a 400 ms setting. Evidence manifest SHA-256 1c4f2695360988cb5c821e12bd8ac673c0f783a1766a89ae6073a55877fc403d; PAPI-97 published the bounded follow-up at c1fc5b023f49d765c4755837f06a10a6f506480e. The spike did not exercise socket transport or Pi daemonless behavior.

Restore the released advisory for successful daemon-backed public ipython user cells only. Use pythonCellTimeoutMs with a 60,000 ms default, a positive override, and zero to disable. Measure from execution dispatch to completion, excluding startup, queue time and internal maintenance. On successful completion over budget, append stderr guidance to move long shell work to bash() and split long Python work into smaller cells. Preserve existing stderr, successful result and namespace state. Do not interrupt, reset or restart the kernel for this advisory.

Keep daemonless behavior, errors, interrupts, transport deadlines, owner watchdog and PAPI-27's separate held scope and history unchanged. Follow docs/product-contract.md; preserve public Pi interfaces and existing settings and state. This task specifies the repair only; it does not authorize implementation, release or activation.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A successful daemon-backed public ipython cell over budget returns its normal value and user stderr with appended actionable bash()/smaller-cell guidance; its namespace is available to the next cell without restart or interrupt.
- [ ] #2 The daemon path uses a 60,000 ms default when unset and honors a positive override and zero disable. At or below budget, no advisory is appended. Timing excludes startup, queue and internal maintenance.
- [ ] #3 Offline regression evidence distinguishes the restored advisory from the original missing-advisory result, with daemonless, failed and interrupted outcomes unchanged and no change to transport deadlines or owner watchdog behavior.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Add `pythonCellTimeoutMs` to the existing settings loader/getter and document it in coding-agent settings: unset defaults to 60,000 ms, positive overrides, zero disables. Carry the resolved advisory budget only from daemon-owned runtime construction (`AgentDaemon` → `createDefaultRuntimeFactory` → session tool construction) into the built-in public `ipython` path. Use daemon ownership, not client presentation mode, to gate it. Direct/daemonless callers keep their current behavior. No new CLI flag, dependency or daemon wire fields.
2. In `ReplKernelManager`, measure the opted-in user request from dispatch (`writeLine`) to its matching `done` using a monotonic elapsed measurement. Do not use current `durationMs` as-is: its start precedes the busy-kernel reuse wait. Reuse the existing dispatch/settlement path without changing reported timing or scheduling. After final status is known, append one guidance line to existing captured stderr only when the cell succeeded and elapsed strictly exceeds a positive budget. Use the ordinary `ipython` stderr rendering and details; keep the result, status, output/attachments and live namespace intact. Recommend `bash()` for long shell work and smaller cells for long Python work. No threshold timer, abort or restart; leave boot, queue wait, restore/snapshot/repair, failure/abort, transport deadlines and Python owner watchdog untouched.
3. Prove behavioral RED then GREEN offline using the existing daemon faux-provider `prompt_and_wait` harness and public tool with local Python (PAPI-97 is the baseline, not a passing regression). With a positive override, assert advisory guidance appended after user stderr, the same successful value, and a subsequent sentinel read in the same kernel. Cover unset 60,000 ms separately, zero, at/below budget, a short execution held behind startup/queue, internal work, daemonless and failure/abort. Use existing gated kernel fixtures and test-side time control where appropriate for timing boundaries; if a real over-60-second unset check is needed, keep it a bounded offline check outside routine CI. Never infer default behavior from an override or use a sleep as a readiness signal. Run changed focused suites and repository checks; record the exact exercised paths and limitations without introducing a production test clock, new test framework, or CI matrix. Add one coding-agent change fragment with v0.10.2 #3691 provenance. No change to PAPI-27, no release or broad parity claim.
<!-- SECTION:PLAN:END -->
