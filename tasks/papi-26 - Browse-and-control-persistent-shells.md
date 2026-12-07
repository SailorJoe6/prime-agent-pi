---
id: PAPI-26
title: Browse and control persistent shells
status: In Progress
assignee: []
created_date: '2026-11-22T22:18:00Z'
updated_date: '2026-12-07T17:13:00Z'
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
  - docs/persistent-shell-worker.md
modified_files:
  - prime-agent-runtime/src/rlm/_persistent_shell.py
  - prime-agent-runtime/src/rlm/persistent_shell.py
  - prime-agent-runtime/test/test_persistent_shell.py
  - docs/persistent-shell-worker.md
  - packages/coding-agent/.changes/papi-26-shell-inventory.md
  - packages/coding-agent/src/modes/daemon/daemon-client.ts
  - packages/coding-agent/src/modes/daemon/daemon-protocol.ts
  - packages/coding-agent/src/modes/daemon/daemon-supervisor.ts
  - packages/coding-agent/src/modes/daemon/persistent-shell-service.ts
  - packages/coding-agent/test/daemon-client.test.ts
  - packages/coding-agent/test/daemon-protocol.test.ts
  - packages/coding-agent/test/daemon-supervisor-lazy-subagents.test.ts
  - packages/coding-agent/test/fixtures/persistent-shell-runtime.ts
  - packages/coding-agent/test/persistent-shell-service.test.ts
  - packages/coding-agent/src/core/keybindings.ts
  - packages/coding-agent/src/modes/agent-connection/daemon-agent-connection.ts
  - packages/coding-agent/src/modes/agent-connection/types.ts
  - packages/coding-agent/src/modes/agents-view/agents-view-mode.ts
  - packages/coding-agent/src/modes/agents-view/persistent-shell-store.ts
  - >-
    packages/coding-agent/src/modes/interactive/components/subagent-summary-line.ts
  - packages/coding-agent/src/modes/interactive/interactive-mode.ts
  - packages/coding-agent/test/agents-view-mode.test.ts
  - packages/coding-agent/test/interactive-mode-status.test.ts
  - packages/coding-agent/test/persistent-shell-store.test.ts
  - packages/coding-agent/test/subagent-summary-line.test.ts
  - packages/coding-agent/src/core/agent-session.ts
  - packages/coding-agent/src/core/tools/ipython.ts
  - packages/coding-agent/test/ipython-provisioner.test.ts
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

### Accepted follow-up: prove catalog membership for optional shell browsing and control

Use one positive selected-catalog membership decision for inventory, selected output and explicit verified local stop. Keep legacy records and proven orphans eligible only where existing facts bind the exact record to the selected catalog. Existing namespace or lineage evidence must establish that binding; a computed path, matching session ID or inherited nested placement alone is insufficient. Withhold unverifiable records. Report incomplete or unavailable inventory when visibility is not proven; return successful zero only when known complete. If the proposed positive case cannot be established from native facts, report the specific limit rather than inventing proof or blanket-banning legacy records.

Keep legacy records and paths in place. Preserve PAPI-25 recovery, Python callers and IDs, worker validation, individual shell-ineligible-ID filtering, bounded refresh and negotiated compatibility. No backfill, migration, foreign sibling or linked-transcript scans, new framework, kernel hydration or startup dependency. Use benign offline decision and preservation checks only. Stop at the next evidence checkpoint; the existing candidate stays on hold and a new candidate requires independent review before any advancement.

### Accepted follow-up: bind new managed shells through the existing kernel bootstrap

Replace the earlier assumed legacy binder as the approach for the checked cases. Derive the canonical creating catalog from the actual saved SessionManager and carry it privately through the existing host-generated bootstrap. Use an optional hook to latch the value to the current managed shell root and session ID after snapshot restore and on existing bootstrap or repair. Recompute or clear it on supported switch, new session, fork, reload and repair paths. Do not trust an inherited parent value, snapshot, ambient environment, public caller claim, matching header or shared path as authority. Bind a nested child only when the host actually knows its applicable catalog; otherwise leave it unbound.

Snapshot one additive private request field only at initial creation of a new record when the current tuple matches. Missing hook, unsupported context or mismatch keeps ordinary unbound synchronous start and recovery. Keep `bash(persistent=True)` synchronous with fresh handles and IDs. Preserve public Python and TypeScript contracts, worker validation and HMAC, PAPI-25 recovery, existing bytes and locations, and custom, disabled, standalone and old runtime behavior. No per-call RPC, host allocation, startup requirement, new store or framework, migration, backfill or foreign scan.

Use one membership decision for optional inventory, selected output and explicit verified local stop against the actual socket-approved canonical catalog, before existing record and worker checks. Preserve positively bound legacy records and proven ownerless records; withhold unproven ones, distinguishing incomplete or unavailable from confirmed zero. Keep private catalog paths, request data and secrets off public UI, daemon wire and errors. Preserve bounded refresh, no kernel hydration and negotiated compatibility. Do not assume a daemon wire or startup change; classify actual format, protocol or fingerprint effects and follow repository compatibility policy if applicable.

Validate with benign offline fixtures through the actual managed bootstrap and synchronous producer, then all three shell operations with two approved catalogs sharing an artifact parent. Cover binding refresh and clearing across restore, switch, fork and unbound startup without inherited authority. Verify legacy and external records keep their bytes, IDs, output and recovery, without a false confirmed zero. Omit the managed bootstrap value in one disposable negative control and require the positive eligibility check to fail; restore actual behavior and prove the positive case. A stop marker proves routing only, not termination. Run each modified test directly, applicable seeded ordering and restore checks, test-policy and full npm run check. Use no live provider credentials, probes or vulnerability reproduction. Stop at the evidence checkpoint for independent review; the held candidate is not Ready.

### Accepted GEN10 follow-up: keep catalog authority internal and follow the current attached session

1. Remove catalog authority from supported public SDK options and factory/provisioner construction. The exported createIpythonTool, createIpythonToolDefinition, IpythonKernelProvisioner and IpythonToolOptions paths remain normally unbound outside the internal saved-session construction path. Carry the host-derived value only through the existing managed bootstrap, tied to the actual saved SessionManager and current root/session ID. Preserve synchronous fresh handles, initial-request-only private binding, restore/repair refresh and clearing, unbound old/custom/external behavior, public contracts, worker validation/HMAC and PAPI-25 records, paths, IDs and recovery. Do not add a public setter, per-call RPC, token, new store or framework.
2. Resolve the attached dock catalog from authoritative current session context after actual resident manager replacement. Prefer the existing current-session metadata and update flow; do not treat launch-time descriptors as current after a switch. Keep legitimate explicit catalog selection and the common membership decision for list, output and verified local stop. No hydration, wrong-catalog fallback, or startup requirement. Classify any actual wire changes and apply capability, schema, compatibility maps and both compatibility directions if needed.

Use benign offline regressions in existing suites: public SDK construction with normal root/ID and no saved manager remains unbound with ordinary start and recovery, while actual managed bootstrap still binds new records. Exercise a supported resident switch through the public connection, actual manager replacement and attached dock refresh across two catalogs sharing an artifact parent. Verify the new catalog record is shown once, prior-catalog records do not populate the attached view, and legitimate explicit prior-catalog selection still works. Retain no-kernel refresh, owner/orphan behavior, exact selection and negotiated compatibility checks. Run each modified test directly, appropriate seeded ordering, targeted disposable controls for the corrected behavior and restored positive checks, test-policy and full npm run check. Record all failures; stop and assess unexpected failures without retry-to-green or timeout inflation. No vulnerability reproduction, exploit development, live probes, real provider credentials or APIs. Stop at one tested evidence checkpoint for independent repair review; no Ready, merge or activation.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Slice 1 — read-only runtime inventory/output bridge (code 6306b6b6fcb20a41cda2f46b4ef2183662e308bd).

Implemented private `python -m rlm._persistent_shell --inventory ABSOLUTE_ROOT SESSION_ID` and `--output ABSOLUTE_ROOT SESSION_ID SHELL_ID` reads. Inventory projects durable IDs and sampled running/completed/unavailable state without starting a session kernel. Live reads use existing worker HMAC authentication; completed reads preserve the original result output boundary. Metadata-only inventory avoids scanning completed output. Responses exclude private request/endpoint/token fields and fail generically for unavailable selected records, relative roots and directory read failures. Fixed the concrete output completion race and rejected non-regular completed output records. Public Python callers, legacy records, positional worker launch, daemon protocol and startup are unchanged.

Validation (macOS arm64, Python 3.11.11): `cd prime-agent-runtime && uv run python -m unittest test.test_persistent_shell -v` passed 10/10. All 10 cases passed serial shuffled seeds 17, 43, 91 using random.Random(seed).shuffle over loader test names, stopping on first failed seed. Five disposable-source negative controls failed their intended assertions: empty inventory, bypassed worker authentication, removed post-auth completion boundary, removed regular-output check, removed absolute-root check. `npm run check` passed including test-policy, types, installer, 31 push-guard cases and browser-smoke, with no formatting fixes. Exact logs and shuffle runner: /var/folders/4_/twy0wz3s1mq650wnqzn1b8rr0000gq/T/papi-26-validation-kqm1azkv.

Read-only independent review found two concrete edges (relative-root acceptance and non-regular output metadata); both were fixed and covered before the final full-file/seed/check runs. Documentation: docs/persistent-shell-worker.md, section PAPI-26 read-only runtime bridge. No runtime activation or release.

Remaining: daemon discovery and durable owner/orphan joins, negotiated daemon list/output/stop, exact authenticated stop control, common roster/dock projection and navigation, exit refresh without a live kernel, deduplication and old/new daemon compatibility tests. The private bridge authenticates serially with the existing per-endpoint five-second failure bound; it must not become an interactive startup dependency. No task AC is marked complete by this foundational slice. Status stays In Progress; no full-task candidate or Final Summary claim.

Slice 2 — optional daemon read-only inventory and selected output (code 5975db30bf573fc8b785d1f5d4430c6c625fcf67; parent 6306b6b6fcb20a41cda2f46b4ef2183662e308bd).

Added supervisor-only persistent_shells capability, list_persistent_shells and get_persistent_shell_output, plus capability/schema-gated client helpers. This additive change raises DAEMON_SCHEMA_REVISION to 37 while retaining protocol 7 and the existing startup schema fingerprint. Missing capability/schema degrades locally without sending unsupported requests. Explicit reads reuse the private runtime bridge; they do not install Python, hydrate a session kernel, or become a startup dependency.

Discovery follows the daemon-selected saved-session artifact root and established nested RLM child layout. Inventory joins live/saved/idle owners by durable session ID, including passive descendants, and distinguishes verified orphans from unavailable records. Custom daemon sessionDir is honored independently of the ambient session directory. Selected output uses the exact session/shell identity and original completion byte boundary. Generic wire errors expose no private record paths or authentication secrets. Stop control and roster/dock UI remain deferred.

Episode-reported validation, not owner reruns (macOS arm64): all 21 service tests and all 112 client/protocol/supervisor tests passed. The three existing wire suites passed shuffled seeds 17, 43, 91; service seeds 26 and 2602 passed after native fixture setup correction, with the final shared helper included in 2602. A disposable runtime copy with no .venv passed all 21 service cases using UV_OFFLINE=1 and cached dependencies. Four disposable-source negative controls failed intended assertions: selected-output projection (5), service ownership join (2), unsupported read falsely returning empty inventory (3), and omitted supervisor catalog owner IDs (1). Production source was not mutated for controls.

Tests used the canonical same-project installed Vitest CLI from the Episode package cwd because this worktree has no node_modules. Fixtures await locked native uv setup pinned to the checkout-local development .venv, never shared kernel bootstrap. Initial missing-runner and copied-layout dependency errors preceded behavioral assertions and are not negative-control evidence. An initial client test readiness failure was fixed by awaiting the concrete command-write event, without sleeps or polling. Final npm run check passed including test-policy, types, installer, 31 push-guard cases and browser smoke, with no formatting fixes. Exact commands, full outputs and control logs: /var/folders/4_/twy0wz3s1mq650wnqzn1b8rr0000gq/T/papi-26-daemon-validation-o_kkcjlp. Documentation and change fragment are in the published code.

This is a bounded read-only daemon checkpoint, not full PAPI-26 completion, live-worker daemon integration, UI acceptance, stop isolation, release or runtime activation proof. Task status stays In Progress and all four ACs remain unchecked. No plan or Final Summary change. No Backlog write was made during the implementation slice while PAPI-80 held the shared write slot.

Slice 3 — explicit authenticated local stop (code 65546eaf2bf1ddd5332c6cc097e7277c83a2b10e; parent 5975db30bf573fc8b785d1f5d4430c6c625fcf67).

Added supervisor-only stop_persistent_shell behind the separate persistent_shell_stop capability and schema revision 38. Protocol 7 and the startup schema fingerprint are unchanged. stopDaemonPersistentShell checks capability/schema and returns unavailable locally without unsupported traffic. The service resolves exact durable session/shell IDs beneath the daemon-selected app artifact tree; it accepts no PID, remote host, arbitrary record path or worker address. Errors redact private paths and secrets. Stop does not become a startup dependency or install Python, bootstrap a shared runtime or hydrate a session kernel.

The private --stop bridge verifies the worker HMAC, sends an operation-specific client proof and exact selected identity on that same connection, and receives success only after durable result publication. The worker signals only its own still-running Popen child group with SIGKILL. A shared lock serializes signaling against poll/reap; SIGCHLD wakes a self-pipe rather than readiness polling. Child process_group=0 preserves the existing worker OS-session behavior. No saved or caller-supplied PID is trusted. Missing, unlaunched, completed, mismatched and unverifiable selections reject without signaling. Public Python handles, read/wait/cancellation semantics and legacy record schema remain unchanged. Older workers reject unsupported stop. A transport failure after an accepted signal can leave its outcome unknown and does not authorize automatic retry. Escaped or detached descendants are not covered by owned-group stop.

Episode-reported validation, not owner reruns (macOS arm64, Python 3.11.11): the final native worker-file run passed all 12 tests; full-file runtime shuffle seeds 26, 2601 and 2602 each passed all 12. The service passed all 23 tests and seed 2603; the three wire suites passed all 117 tests under seeds 2601 and 2602. Final integrated runs of all four modified TypeScript suites passed all 140 tests under seeds 2604 and 2605. Offline event-gated fixtures prove selected-group termination, including an in-group descendant, while the other job remains responsive and exits normally. Rejected selections affect neither job, including wrong IDs/tokens, copied foreign endpoint plus secret, completion, unlaunched records and a wait proof used for stop. Service tests use the real private runtime bridge; socket tests cover negotiation, completed-stop rejection, unchanged output, legacy listing and sanitized errors without kernel hydration. Independent read-only source review found no concrete safety or compatibility finding; it was not an independent test rerun.

Four disposable-source negative controls failed intended assertions: direct-child kill instead of group kill left the descendant gate open; removing exact worker selection matching killed the foreign toy and failed its liveness assertion; false service stop success left the selected job running; wrong client result identity failed the supported-stop case. Production source was not reverted for controls. Initial attempts caught a child OS-session regression and an incorrect completed-stop test assumption; both were corrected before final validation. A copied-control module-resolution error and a chained relative-directory command error preceded behavioral assertions and are not negative-control evidence. One successful runtime shuffle emitted an existing asyncio slow-task diagnostic. Final npm run check passed, including test-policy, types, installer, 31 push-guard cases and browser smoke, without formatting changes; the first check formatted the two service files. Exact commands, outputs and controls: /var/folders/4_/twy0wz3s1mq650wnqzn1b8rr0000gq/T/papi-26-stop-validation-0fechztn.

Documentation and the existing change fragment are in the published code. This is one bounded local stop checkpoint, not full PAPI-26 completion, UI acceptance, live-daemon stop integration, cross-platform proof, release or runtime activation. No Backlog write occurred during the implementation slice. Task status stays In Progress, all four ACs remain unchecked, and the plan and Final Summary are unchanged.

Combined offline candidate — c2d0861298213f68b7b92f42f4724559c81e6d7f (tree 77ccc208bdb68d8101dd2b26ccebce97e4c042f9; integration basis e5c4410a5555fec75e1410d86511af48abe0cbdc). The final roster/dock slice shares the durable session/shell projection, distinguishes orphan and unverified records, and wires selected output, explicit verified local stop, durable owner navigation and daemon-driven exit refresh through optional negotiated helpers. This records evidence for review, not acceptance.

AC 1 — counts and orphan distinction: Episode-reported offline service, store and roster cases cover durable owner and orphan classification, counting owned records separately, and duplicate/unknown record handling.
AC 2 — selected output: Episode-reported runtime, daemon, store and roster fixtures distinguish jobs with the same label, verify output for the selected identity, and ignore late output after selection changes.
AC 3 — explicit stop isolation: Episode-reported offline owned worker fixtures show the selected verified job stops while its peer remains responsive and rejected requests leave jobs untouched. Service, wire, store and roster fixtures cover negotiated stop, exact selection and stale/unsupported rejection. No arbitrary process or remote stop is evidenced or in scope.
AC 4 — idle owner, deduplication, navigation and exit: Episode-reported roster, dock and store fixtures cover idle saved owners, single counting across projections, navigation to the durable owner, and daemon refresh updating counts without a live kernel. Failed refresh remains distinct from an empty result.

Episode-reported validation: the final roster/dock checkpoint passed 278/278 tests across six suites directly and at each of seeds 2611 and 2612, targeted disposable negative controls, and npm run check. The preceding stop checkpoint reported 12 worker tests and 140 integrated TypeScript tests; earlier runtime and daemon checkpoint results remain recorded above. These are offline fixture results, including owned local worker and socket fixtures, not owner or coordinator reruns. The owner independently verified publication, candidate/tree and changed paths, task blob and quiescence, and spot-checked named committed test cases for the mapping. The coordinator separately confirmed publication and exact main/task evidence. Independent full-candidate review, live interactive roster/dock against a deployed daemon, cross-platform behavior, release and runtime activation are not established. PAPI-26 stays In Progress with all four ACs unchecked; no Final Summary or plan change.

Defensive revision checkpoint — ea868cb5ee50b45382fc9f615c863873e7852225 (tree 2ba8084c8dae7d4f0ad02cc0efa95b9bf2957fa2; parent c2d0861298213f68b7b92f42f4724559c81e6d7f; integration basis main e5c4410a5555fec75e1410d86511af48abe0cbdc). The earlier independent review found five material issues in the parent candidate. Preserve those findings and the prior evidence as history; this entry records the Episode's reported response, not independent closure.

1. Shell identification (AC2/3): rows put the distinguishing shell identity and state before owner metadata at normal 80-column width.
2. Durable navigation (AC4): following a selected shell's owner resolves the exact durable ID in the global roster, including unloaded saved or idle owners, without opening chat or hydrating a kernel.
3. Catalog scope (AC1/2/4; also relevant to stop isolation in AC3): discovery, output and stop use the same selected app-managed session catalog as the roster rather than the daemon default alone. No arbitrary root or endpoint is exposed through shell actions.
4. Refresh (AC2): valid selected output survives unchanged or reordered inventory. Selection and stale-response guards remain in place.
5. Bridge trust boundary: app-managed Python bridge imports run in isolated mode, separate from ambient and project import paths. The positive import-origin check used the installed runtime and standard library with an empty ambient directory; it did not use a shadow module or payload.

Dock notice (AC1/4): an initial inventory failure shows a non-selectable warning; confirmed empty and unsupported remain quiet. The Episode reports negotiated compatibility, verified local-only explicit stop, and no startup dependency or wire/schema changes.

Episode-reported offline evidence, macOS arm64 / Node 25.6.0: 427/427 focused tests passed across ten suites directly and at each of shuffle seeds 2631 and 2632, with no retries. Targeted disposable controls failed their intended assertions after fixture setup was corrected. Final npm run check passed without formatting changes. The selected-catalog socket fixture used benign records and a stub for routing, not actual stop termination proof; existing offline owned-worker service cases were rerun. Logs: /var/folders/4_/twy0wz3s1mq650wnqzn1b8rr0000gq/T/papi-26-defensive-validation-37x__3kr.

Independent owner and coordinator checks verified the published code/tree and exact task evidence. The owner also verified clean workspaces, changed paths, and Episode/delegate quiescence. Neither reran the tests or independently confirmed repair acceptance on this revision. Live GUI, a deployed daemon, and cross-platform behavior remain untested; independent read-only re-review of this exact revision is pending. PAPI-26 remains In Progress with all four acceptance criteria unchecked. No plan or Final Summary change.

Client catalog routing checkpoint — 9df2c5e7e820638667d27cd5f43de60edefade5a (tree 2f7227b8538ce7cac927f036c458ffd919911ada; parent ea868cb5ee50b45382fc9f615c863873e7852225; integration basis main e5c4410a5555fec75e1410d86511af48abe0cbdc). The prior independent follow-up found that a roster using a client-selected session directory could still show shell inventory, output and stop from the supervisor's default catalog. This affected owner counts and navigation (AC1/4), and put selected output and stop (AC2/3) in the wrong catalog context. The reviewer did not find a stop switching between peers within one catalog. This entry records the Episode's reported response, not independent closure; retain all earlier findings and evidence.

The Episode reports that shell list, selected output and explicit stop now require the same daemon-approved app-managed catalog as the roster. The roster supplies its selected catalog context and the dock uses its attached session context. Missing or invalid bindings fail unavailable without falling back to another catalog. A catalog change clears the previous selection even if session and shell IDs match, and stale-response guards remain in place. The optional capability is negotiated at schema revision 39; protocol 7 and startup compatibility are unchanged. No arbitrary artifact roots, endpoints or process IDs are accepted by shell actions; verified local-only stop behavior remains in place.

Episode-reported offline validation, macOS arm64 / Node 25.6.0: 433/433 tests across ten suites passed directly and at each of shuffle seeds 2651 and 2652, without retries. Benign socket fixtures distinguish client, supervisor and ambient catalogs and cover routing for all three actions. The stop socket fixture checks a routing marker, not process termination. The existing owned-worker service cases passed unchanged. Four disposable source controls failed intended assertions, and final npm run check passed. Logs: /var/folders/4_/twy0wz3s1mq650wnqzn1b8rr0000gq/T/papi-26-client-catalog-b5g323md.

The owner and coordinator independently verified the published candidate, tree, integration basis and selected task evidence. The owner also checked clean workspaces, changed paths and Episode/delegate quiescence. These checks were not test reruns or independent confirmation of repair closure. Live GUI, a deployed daemon and cross-platform behavior remain untested. PAPI-26 remains In Progress with all four ACs unchecked; no plan or Final Summary change.

Shared-root membership and refresh checkpoint — cf1a1068d05ee02aeb398f979e3b5a7fb6f7036f (tree c2b40c9e205277890ecdbdf12cc3373d82dc1a81; parent 9df2c5e7e820638667d27cd5f43de60edefade5a; integration basis main e5c4410a5555fec75e1410d86511af48abe0cbdc). Independent review of the parent found that different session catalogs sharing one artifact root could expose the same shell records, and that periodic binding refresh fetched a full saved-session response. This entry records the Episode's reported response, not independent closure. Preserve earlier findings and evidence.

For catalog membership (AC1–4), the Episode reports that inventory, selected output and explicit local stop now require proof that the record belongs to the selected catalog, including when catalogs share an artifact root. Ambiguous or foreign records are excluded and cannot be acted on. Proven descendant attribution preserves genuine nested orphans without moving legacy records or treating every unknown owner as foreign. Existing verified-worker stop and isolated bridge behavior were not changed.

For refresh, the Episode reports that binding uses the existing negotiated saved-session page with a one-item limit, preserving socket and selected-context scope. The optional feature degrades locally without an unpaged fallback when paging is unavailable. This bounds the response sent to the client; it does not establish lower server scan or IPC cost. No new wire protocol or startup dependency is claimed.

Episode-reported benign offline validation: 441/441 tests across ten files passed directly and at each of sequential shuffle seeds 2677 and 2678. Fixtures covered shared and distinct roots, explicit and attached contexts, ambiguous attribution, genuine nested orphans, and binding request size and compatibility. The stop socket fixture used a toy marker to verify routing only, not process termination. Existing owned-worker service cases passed. Six disposable controls failed their intended assertions; final npm run check passed without formatting changes. Logs: /var/folders/4_/twy0wz3s1mq650wnqzn1b8rr0000gq/T/papi-26-membership-7oja16hb.

The owner and coordinator independently verified published code, tree, main and task evidence. The owner checked clean workspaces, changed paths and Episode/delegate quiescence. These checks were not test reruns or independent confirmation of repair closure. Live GUI, deployed-daemon and cross-platform behavior remain untested. PAPI-26 stays In Progress, all four ACs unchecked; no plan or Final Summary change.

Accepted defensive findings — baseline 33f269422c72fd40a22d3f7882abed7b5d793ff1 remains on HOLD. The withdrawn ownership-proof attempt was not published. Its offline run passed 51/57: service 29/29 and supervisor 22/28. Four failures were successful-empty versus unavailable expectation mismatches, not established compatibility blockers. Two populated shared-root cases admitted an ambiguously attributed inventory row (3 rather than 2); their output and stop assertions were not reached. No wrong stop or output disclosure was observed. Three additional service tests in the withdrawn patch were not run. No seeds, negative controls, or final repository check ran for that attempt. This rejects that implementation, not every alternative.

The read-only assessment found that legacy requests and results retain the session and shell IDs, not the creating catalog. A matching selected transcript/header, session ID and computed shared artifact path, or absence of a sibling match, does not prove catalog ownership of the shell record. Root accepted withholding unverifiable records from optional browser visibility and control, without changing native recovery or declaring the baseline accepted.

GEN9 evidence limit and accepted change of approach — candidate 33f269422c72fd40a22d3f7882abed7b5d793ff1 remains on HOLD. GEN9 published no code. Its checked legacy request/result, managed root/session ID, saved header, ledger lineage, session lease and local worker identity do not bind the exact checked saved-owner or orphan shell records to their creating catalog. This is a specific evidence limit, not universal infeasibility or a blanket finding against legacy records. The Episode reported benign offline recovery preserved the original ID/output and record hashes, and test-policy passed; those checks do not prove catalog membership or stop behavior. No test reruns or live validation are claimed by the owning Conversation. Keep the earlier withdrawn-attempt findings and counts as history.

The earlier no-new-provenance-format recommendation was a proposed means, not a product constraint. Root accepted one forward-only private catalog value on new managed records, supplied by the existing host-generated bootstrap. This is implementation direction, not a tested repair or candidate acceptance. No per-call preparation RPC, host allocation, migration, backfill or change to existing recovery is authorized.

GEN10 bootstrap catalog-binding checkpoint — b4f68394632c5502521ae83236ced49f899d7eb0 (tree 83172f96ef3074047ce2af7b33590fbd482937ee; parent 33f269422c72fd40a22d3f7882abed7b5d793ff1; integration basis main e5c4410a5555fec75e1410d86511af48abe0cbdc). The Episode reports that the saved SessionManager supplies canonical creating-catalog context through the existing managed kernel bootstrap. The optional private hook binds it to the current managed root and session ID; the synchronous producer records it only at initial creation of a new matching request. Missing, unsupported or mismatched context leaves ordinary unbound start/recovery intact. No migration or backfill. One selected-catalog membership decision serves inventory, selected output and explicit local stop before existing worker checks. Unverifiable records are withheld without reporting confirmed empty; proven bound ownerless records remain eligible. Preserve prior findings: this is a candidate checkpoint, not independent repair acceptance.

Reported compatibility: one additive private request field under existing schemaVersion 1, with legacy bytes/paths, Python callers and IDs, worker validation and PAPI-25 recovery unchanged. No daemon wire-shape change: protocol 7, schema 39 and startup protocol fingerprint remain unchanged; the runtime source-content fingerprint changes. The old hook may be absent without blocking startup; older inspection runtimes may leave optional browsing unavailable.

Episode-reported offline validation: 479/479 TypeScript tests across eleven files directly and at each of sequential shuffle seeds 2711 and 2712; 12/12 native worker tests directly and at each of the same seeds. The disposable omission control failed the intended positive eligibility check, then passed with the exact source restored. Final npm run check passed. Shared-root socket markers verify stop routing only. Separate existing owned-worker cases cover termination; the routing marker is not termination evidence. Logs: /var/folders/4_/twy0wz3s1mq650wnqzn1b8rr0000gq/T/papi-26-bootstrap-binding-oifexjx3.

Owner and coordinator independently checked the published candidate, main, changed paths and task evidence; the owner checked clean workspaces and Episode/delegate quiescence. These were not test reruns or a verdict on the repair. Protocol-repair fault injection, the old installed-runtime matrix, live/deployed GUI and daemon behavior, and cross-platform behavior remain untested. PAPI-26 stays In Progress, all four ACs unchecked; no plan or Final Summary change.

Accepted GEN10 review findings — HOLD b4f68394632c5502521ae83236ced49f899d7eb0 (tree 83172f96ef3074047ce2af7b33590fbd482937ee; integration main e5c4410a5555fec75e1410d86511af48abe0cbdc). Independent reviewer expert-review-papi26-gen10-full (session 01a25173-cc92-7104-b0af-d853bdb98be0, openai-codex/gpt-6.2-astra/high) inspected the full 28-path candidate and existing offline evidence without rerunning tests. Review admission task 827bd174ccd93fe4a81355d09d31109e1b82f94a/cabe97f21f19092677a389ed279eeaabf31431c6 is distinct from verified evidence-only successor bebddda64bc82b566f0fa9773986734952ad2136/ebd857f2d783af7602d5ade8e632866405bf4be1. Root accepted two material supported-path findings: public SDK construction exposes catalog authority that belongs only to the managed saved-session host (AC1–3); after an attached resident switches catalogs, the dock can retain launch-time catalog context rather than follow its current session (AC1/4). Earlier reported 479 TypeScript and 12 native worker checks per run, omission/restoration control and repository check remain historical evidence, not closure. Stop fixture markers establish routing only; termination evidence is separate. This records accepted corrective scope, not a tested repair or candidate acceptance.
<!-- SECTION:NOTES:END -->
