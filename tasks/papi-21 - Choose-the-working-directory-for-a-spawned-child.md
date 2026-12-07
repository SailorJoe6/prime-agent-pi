---
id: PAPI-21
title: Choose the working directory for a spawned child
status: Done
assignee: []
created_date: '2026-11-22T22:18:00Z'
updated_date: '2026-12-07T10:40:00Z'
labels: []
milestone: m-3
dependencies: []
references:
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/c6d4da9421e6087e3fc1a763e947cf37153cd76f
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/6cd28f90e2391441850485c94b3ff099f579ef7a/prime-agent-runtime/src/rlm/__init__.py
documentation:
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/dfba53a40c277c8341930024b014ffbdaf7e1e68/docs/upstream-feature-inventory.md#python-shell-and-durable-session-control
  - packages/coding-agent/docs/rlm-runtime.md
modified_files:
  - packages/coding-agent/.changes/papi-21-child-cwd.md
  - packages/coding-agent/docs/rlm-runtime.md
  - packages/coding-agent/src/core/agent-session-runtime.ts
  - packages/coding-agent/src/core/agent-session.ts
  - packages/coding-agent/src/core/resource-loader.ts
  - packages/coding-agent/src/core/rlm-runtime.ts
  - packages/coding-agent/src/modes/daemon/daemon-mode.ts
  - packages/coding-agent/test/agent-session-recursion.test.ts
  - packages/coding-agent/test/daemon-mode.test.ts
  - packages/coding-agent/test/suite/agent-session-runtime.test.ts
  - prime-agent-runtime/src/rlm/__init__.py
  - prime-agent-runtime/test/test_subagent_registry.py
type: feature
ordinal: 21000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
v0.10.3 cwd on child spawn, Python spawn + daemon admission. Root-create cwd is already present; not TASK-3 checkout relocation. Preserve existing Python callers, session IDs and legacy records; negotiate optional daemon features.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A child reads a harmless cwd-specific AGENTS.md marker while parent cwd stays put.
- [x] #2 Omitted cwd retains old inheritance.
- [x] #3 Invalid directory fails without child.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
### Operator-approved shared task write permission

- Before any native task edit, commit, or push (including plan, notes, AC evidence, metadata, or an automatic timestamp), stop your code/tests and any code-writing delegates. Report the proposed exact update to your owning Conversation, and wait without editing for a fresh short coordinator grant naming PAPI-21, the current task tip, the writer, and the permitted fields.
- The owning Conversation owns lifecycle status. The Episode may be named to write content at a checkpoint. Startup, execute, checkpoints, candidate reporting, Ready and Done do not themselves confer write permission. No whole-execute grant, foreign edit, or retroactive permission.
- Under an actual grant, perform only the permitted native update, publication and readback. Report the result and wait for owner verification and explicit window release before resuming that writer's code/tests. Do not hold a slot through that writer's implementation or tests, or freeze unrelated work.
- If canonical bookkeeping is due without permission, report and propose it, then wait before writing. Reads and safe synchronization under the normal workflow remain permitted. Mandatory bookkeeping does not supply write authority.

1. Add optional keyword-only `cwd: str | None = None` to both Python `rlm.spawn` entry points. Carry it in the existing `rlm.run` host request only when supplied; retain existing handles, callers, and factory defaults. Use upstream #3849 as the behavior reference, not as a port of its Rust architecture.
2. At child spawn admission, resolve an explicit path relative to the parent session cwd (or accept an absolute path), canonicalize it, and require an existing directory before allocating or publishing a child. Pass the effective directory to the actual daemon child session/runtime and its normal tool and AGENTS.md discovery. Do not change parent or process cwd, session/child IDs, family links, or record formats. Omission follows the existing inheritance path, including inline callers; do not silently discard an explicit cwd on another supported spawn path. Root create and checkout relocation are out of scope.
3. Trace the existing Python-host and daemon boundaries. Keep daemon wire unchanged if the option stays in the local host/runtime path. If a daemon wire extension is needed, negotiate only the optional spawn-cwd feature with the actual serving peer, apply the schema/compatibility rules, and ensure unsupported explicit requests fail clearly rather than falling back to the parent directory. Cover old callers on the new implementation and new callers against the old host or daemon seam, as applicable; omitted requests must keep working and startup/attach must not require the feature. Preserve public TypeScript extensibility and the Python-first, Orca and Prime Claw contracts.
4. Add offline Python tests for forwarding and omission, and TypeScript tests through real child admission with a faux provider and temporary directories. Prove the explicit child sees a harmless cwd-specific AGENTS.md marker and the parent keeps its own cwd/context; omitted cwd still inherits; missing and non-directory paths fail with no child admitted or recorded. Use a regression control that fails if the selected cwd is lost, run affected files and project checks, and document the option and any actual compatibility limits. Add the package change fragment; no version, install, runtime activation, or release work.

Implemented the planned cwd slice; no daemon wire extension was needed. Validation and test-isolation corrections are recorded in Implementation Notes.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Implemented optional keyword-only cwd in both Python spawn entry points. Explicit cwd travels only when supplied, resolves relative to the parent session cwd, is canonicalized and validated before child allocation, and reaches inline, AgentSessionRuntime-hosted, and daemon-hosted child creation. Omission/None preserves inheritance. Parent cwd/context, child handles, and durable record shapes are unchanged. Inline explicit children rediscover AGENTS context while retaining inherited extensions/skills. No daemon command/event/schema changes: this is the existing local kernel-host request and in-process runtime host. Old hosts reject the explicit unsupported keyword; omission retains the old request shape.

Validation:
- Runtime root: uv run python -m unittest discover -s test -p test_subagent_registry.py (29 passed); test_factory.py (33 passed). Removing cwd forwarding caused six provided-cwd subcases to fail, then restoration passed.
- coding-agent root: npx tsx ../../node_modules/vitest/dist/cli.js --run test/agent-session-recursion.test.ts (117 passed). Focused PAPI-21 cases passed shuffle seeds 21 and 721. Removing inline cwd selection failed the new cwd test; restored.
- coding-agent root: same runner --run test/suite/agent-session-runtime.test.ts (40 passed unshuffled and seed22). Removing runtime-host cwd selection failed the new test; restored.
- Daemon focused PAPI-21: seven passed. Removing daemon cwd selection failed both explicit directory cases while omitted passed; restored.
- All new cases use temporary directories and faux/offline providers; AGENTS markers reach child context, parent context/cwd remains unchanged, and invalid paths leave no child/artifact/ledger allocation.

Validation corrections: initial inline run had one startup failure while the optional agentDir fallback was being fixed; the corrected full file passed. Worker full daemon run had two unrelated inherited-depth failures (RLM_DEPTH=1). Initial runtime full run had two ambient-environment failures (depth and model cycle); its initial and incomplete-isolation runs each attempted Anthropic twice with invalid test credentials (401), so neither is offline evidence. Test-only HOME/agent-dir/depth isolation, faux model-cycle scoping and explicit faux model forwarding in replacement factories removed those live-provider attempts; final 40-test full and shuffled outputs contain no provider errors. No test skips, retries or weakened assertions were added.

Final daemon validation from the Episode root with RLM_DEPTH=0: 129/129 passed; focused PAPI-21 shuffle seeds21 and721 each 7/7 passed. Final npm run check passed with no fixes (including check:test-policy, TypeScript, installer, 31 push-guard cases, and browser smoke). Source-loss controls were restored before final checks.

Accepted context-policy revision against code c8d0fda686b912178fe364e655d2452497177acf: explicit inline child cwd now delegates context selection to the existing resource loader. Stock DefaultResourceLoader applies noContextFiles and agentsFilesOverride at the selected cwd; caller-owned virtual loaders retain their context authority. Omitted cwd continues using inherited resources. No new public method, daemon wire, session-record, or parent-cwd change; getAgentsFiles accepts an optional cwd and retains its no-argument behavior.

Offline SDK admission coverage now proves positive stock discovery with a temporary agentDir plus disabled, transformed-override, and caller-owned virtual context policies. The existing invalid-path and omitted/parent cases remain. The modified recursion file passed 120/120 with ambient RLM_DEPTH/RLM_MAX_DEPTH cleared. Its initial worker run inherited RLM_DEPTH=1 and failed one existing unrelated depth test (119 passed); that run is not represented as a clean full-file pass. Focused PAPI-21 runs passed 8/8 at shuffle seeds 21 and 721. Existing resource-loader suite passed 28/28. Restoring the original unconditional context scan made all three new policy cases fail; restoring the repair passed all eight focused cases. npm run check passed without fixes, including check:test-policy, types, installer, 31 push-guard cases and browser smoke. Evidence: /tmp/papi21-revision-{resource,check,seed21,seed721,mutation,final}.log. No lifecycle status, release, runtime activation, CI or merge operation performed.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Added cwd selection to Python child spawning across inline and daemon-backed admission. Stock inline context discovery honors disabled and override policies at the selected cwd; caller-owned loaders retain context authority. Omitted cwd still inherits. Invalid directories fail before child allocation. Documented compatibility limits and added offline SDK policy tests with regression controls. The reviewed candidate was integrated into main at dfa0c533039878571593a80479d0938e0374447b; no runtime activation or release was performed.
<!-- SECTION:FINAL_SUMMARY:END -->
