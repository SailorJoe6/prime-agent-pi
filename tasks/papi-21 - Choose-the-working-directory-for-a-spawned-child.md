---
id: PAPI-21
title: Choose the working directory for a spawned child
status: In Planning
assignee: []
created_date: '2026-11-22T22:18:00Z'
updated_date: '2026-12-07T09:45:00Z'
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
type: feature
ordinal: 21000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
v0.10.3 cwd on child spawn, Python spawn + daemon admission. Root-create cwd is already present; not TASK-3 checkout relocation. Preserve existing Python callers, session IDs and legacy records; negotiate optional daemon features.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A child reads a harmless cwd-specific AGENTS.md marker while parent cwd stays put.
- [ ] #2 Omitted cwd retains old inheritance.
- [ ] #3 Invalid directory fails without child.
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
<!-- SECTION:PLAN:END -->
