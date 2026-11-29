---
id: PAPI-34
title: Summarize executed shell commands on collapsed Python cards
status: Ready for Merge
assignee: []
created_date: '2026-11-22T22:18:00Z'
updated_date: '2026-11-29T19:16:00Z'
labels: []
milestone: m-0
dependencies: []
references:
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/d38bcb56e3b800f0f728136a07bdeec37cd1039d
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/6cd28f90e2391441850485c94b3ff099f579ef7a/packages/coding-agent/src/core/tools/code-preview.ts
documentation:
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/dfba53a40c277c8341930024b014ffbdaf7e1e68/docs/upstream-feature-inventory.md#commands-installation-and-terminal-controls
  - docs/python-cell-previews.md
modified_files:
  - docs/python-cell-previews.md
  - packages/coding-agent/.changes/papi-34-shell-cell-preview.md
  - packages/coding-agent/src/core/kernel/repl-manager.ts
  - packages/coding-agent/src/core/kernel/shared.ts
  - packages/coding-agent/src/core/tools/ipython.ts
  - packages/coding-agent/src/modes/interactive/components/ipython-cell.ts
  - packages/coding-agent/test/ipython-cell-preview.test.ts
  - packages/coding-agent/test/repl-kernel-abort.test.ts
  - prime-agent-runtime/src/rlm/bash.py
  - prime-agent-runtime/test/test_repl.py
type: feature
ordinal: 34000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
v0.10.0 d38bcb56e3b8 (corrected inventory). Cell observations/result details + built-in collapsed renderer. Display only: no change to ipython identity, Python await behavior, command execution or old-record replay.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A helper issuing two harmless commands shows first actual command plus one more.
- [x] #2 An unexecuted branch containing a literal command is not counted.
- [x] #3 Expanded view still shows original cell.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Match released upstream v0.10.0 (`d38bcb56e3b800f0f728136a07bdeec37cd1039d`): summarize the first actually launched `bash()` command and the count of further calls, including indirect helper calls. Use the existing Python BashHandle launch/activity and cell-result path (`prime-agent-runtime/src/rlm/bash.py`, `core/kernel/repl-manager.ts` and `shared.ts`, `core/tools/ipython.ts`). Prefer reusing the attributable launch activity if sufficient; otherwise use small optional display metadata. Keep per-cell attribution and bounded first-command text/count/nonblank command lines; exclude completion duplicates, unrelated/background-cell activity, and unexecuted source. Preserve tool identity, shell handling, Python await/return/error behavior, and the daemon/extension contract. Do not add telemetry.
2. In the built-in `ipython-cell.ts` collapsed renderer, follow the released shell-dominance rule (executed nonblank command lines times two at least the nonblank Python body lines). Use the existing shell preview formatter on the first actual command and show `+N more` for remaining calls. Keep existing preview behavior when optional metadata is absent or the cell is not shell-heavy; expanded rendering shows the original code and existing output, and old records/extensions continue to work without migration.
3. Add focused existing-suite tests through the real/offline kernel-to-result boundary and collapsed/expanded rendering: two harmless commands through a helper, unexecuted branch not counted, no cross-cell leakage, old-record fallback, and original expanded code. Prove the regression fails without the behavior, run changed tests directly plus `npm run check`, `npm run check:test-policy`, and relevant runtime checks if Python changes; record exact results and limits. Add a ticket-specific coding-agent changelog fragment. Keep the parity inventory’s shell-card evidence scoped to PAPI-34; coordinate any shared-paragraph edit (PAPI-29/PAPI-30) or record the verified result in this ticket rather than rewriting adjacent claims.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Verified v0.10.0 d38bcb56e3b8: the existing bash-activity frame tracks residency (pid/id/active) and includes completion, not command text. This slice uses the released additive launch display MIME with the existing request-ID match and bounded aggregate. Pre-fix Python and TUI regressions failed on the missing observation/preview as expected.

Candidate validation: npm run check (including check:test-policy; also run standalone) passed. From packages/coding-agent, npx tsx ../../node_modules/vitest/dist/cli.js --run --sequence.shuffle --sequence.seed=<34 or 340> test/repl-kernel-abort.test.ts test/ipython-cell-preview.test.ts: 22/22 each seed. Removing tool-details forwarding made the offline protocol test fail as expected. From prime-agent-runtime, after uv sync --locked, .venv/bin/python -m unittest discover -s test -p test_repl.py with -k bash and -k papi_34: 13/13 and 1/1 (unset PRIME_AGENT_INTERNAL_ORPHAN_PROCESS_JOURNAL, PRIME_AGENT_BASH_SHELL, PRIME_AGENT_KERNEL_OWNER_PID, PRIME_AGENT_FACTORY_SETTINGS_PATH). Broad test_repl.py with inherited environment: 5 failures/errors; unchanged f02d0183a reproduces four (lazy import, deferred SIGINT, two factory cases), while the candidate also exceeded the 500 ms startup assertion once. Broad test_bash.py with those four variables unset: 59/60, with the no-event-loop import assertion also failing at f02d0183a. No manual TUI or cross-platform run.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Collapsed shell-heavy Python cards now show the first actual bash() launch plus a count of further launches. The per-cell summary excludes skipped source and other cells. Original expanded source/output and old-record fallback remain unchanged. Focused regressions cover all three criteria.
<!-- SECTION:FINAL_SUMMARY:END -->
