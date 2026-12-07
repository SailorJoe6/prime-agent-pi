---
id: PAPI-26
title: Browse and control persistent shells
status: In Planning
assignee: []
created_date: '2026-11-22T22:18:00Z'
updated_date: '2026-12-07T12:07:00Z'
labels: []
milestone: m-3
dependencies:
  - PAPI-25
references:
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/69a826f982f9141bd0ee629767b36458cc69867f
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/6cd28f90e2391441850485c94b3ff099f579ef7a/packages/coding-agent/src/modes/agents-view/agents-view-mode.ts
documentation:
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/dfba53a40c277c8341930024b014ffbdaf7e1e68/docs/upstream-feature-inventory.md#python-shell-and-durable-session-control
type: feature
ordinal: 26000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
richer roster v0.10.3 roster counts and navigation, agents view + daemon shell inventory. Requires durable shell identity and inventory; optional UI must degrade with older daemon. Preserve existing Python callers, session IDs and legacy records; negotiate optional daemon features.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Counts match owned fixtures (orphan distinguished).
- [ ] #2 Opening a selected shell reveals its output, not another's.
- [ ] #3 Explicit stop changes only selected verified shell.
- [ ] #4 An idle owner shows its shell once in roster and dock. Following the shell selects the owner; exit updates counts without a live session kernel.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Use upstream 69a826f98 for behavior and PAPI-25 for Pi identity. Keep this to local app-managed persistent shells; no general process or remote command interface.

1. In the daemon, project a shell inventory from the existing PAPI-25 session-artifact records and worker identity. Join with known live/saved sessions by durable session ID, not an active route, label, PID, or cwd; distinguish verified ownerless rows from owned rows, including inactive owners. Do not hydrate a kernel to list or refresh a shell. Keep identity and output bounded to the selected record. Reuse worker authentication and the existing completed-result rules; never expose private record paths or secrets on the wire.
2. Add only the negotiated list/output/stop support needed by the UI. Resolve output and explicit stop against the exact selected app-owned shell; reject stale/mismatched or unverifiable targets without affecting any job. Use only a verified local worker for stop, never a stored or caller-supplied PID or arbitrary address. Keep the old daemon usable: map new commands/events in daemon-protocol and its schema compatibility rules; check the advertised capability before use and degrade only the optional UI. No startup dependency or changes to public TypeScript extension hooks, legacy records, Python callers/IDs, Orca or Prime Claw behavior.
3. In agents-view-mode and the dock, use a common projection of inventory state. Show per-owner running counts and a distinct orphan group; count persistent shells only once if also seen via live activity. Detail opens the selected output; following an owned shell resolves its actual live/saved owner through existing roster navigation. Reconcile exit with a daemon-owned refresh/status source, including with no live kernel; completed output can remain browsable without counting as running. Do not treat a failed refresh as an empty successful inventory or let stale replies retarget a selection.
4. Exercise the worker/daemon and visible UI paths with deterministic offline fixtures: two distinct jobs and outputs, same labels, stale/foreign identity rejection and stop isolation, orphan and saved/idle owners, deduplication, follow-owner and exit with no kernel, and both old/new compatibility directions. Use the existing Python persistent-shell, daemon and agents-view/dock suites where applicable; run changed files directly, focused seeded runs for ordering, intended negative controls, and npm run check. Document local scope, explicit stop and older-daemon limits in the persistent-shell docs; add a user-facing change fragment.

### Operator-approved shared task write permission

- Before any native task edit, commit, or push (including plan, notes, AC evidence, metadata, or an automatic timestamp), stop your code/tests and any code-writing delegates. Report the proposed exact update to your owning Conversation, and wait without editing for a fresh short coordinator grant naming PAPI-26, the current task tip, the writer, and the permitted fields.
- The owning Conversation owns lifecycle status. The Episode may be named to write content at a checkpoint. Startup, execute, checkpoints, candidate reporting, Ready and Done do not themselves confer write permission. No whole-execute grant, foreign edit, or retroactive permission.
- Under an actual grant, perform only the permitted native update, publication and readback. Report the result and wait for owner verification and explicit window release before resuming that writer's code/tests. Do not hold a slot through that writer's implementation or tests, or freeze unrelated work.
- If canonical bookkeeping is due without permission, report and propose it, then wait before writing. Reads and safe synchronization under the normal workflow remain permitted. Mandatory bookkeeping does not supply write authority.
<!-- SECTION:PLAN:END -->
