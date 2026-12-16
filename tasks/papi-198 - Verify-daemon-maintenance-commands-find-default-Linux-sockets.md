---
id: PAPI-198
title: Verify daemon maintenance commands find default Linux sockets
status: In Progress
assignee: []
created_date: '2026-12-07T17:27:00Z'
updated_date: '2026-12-16T04:30:00Z'
labels: []
milestone: m-3
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.3
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/efb25e2be62507f8a13a157545d031da213abac9/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/6eca1ec47d7e49c903abc5d3af2b6148f376d6fe
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/utils/daemon-socket-path.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/modes/daemon/daemon-socket.ts
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
modified_files:
  - packages/coding-agent/test/daemon-ps.test.ts
type: spike
ordinal: 198000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable v0.10.3. Outcome: Status, doctor and shutdown can discover the supported default daemon for Linux uid 1000 and root instead of excluding its default socket directory. Pi analogue at e5c4410a5555fec75e1410d86511af48abe0cbdc: packages/coding-agent/src/utils/daemon-socket-path.ts, packages/coding-agent/src/modes/daemon/daemon-socket.ts. Evidence limit: Pi discovery/path helpers exist but command-wide handling of these exact default identities was not traced. Read-only intake; no reproduction/test execution or confirmed Pi defect is claimed. Preserve documented extensibility, Python callers, state, selected provider/account and existing live task ownership.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Status, doctor and shutdown can discover the supported default daemon for Linux uid 1000 and root instead of excluding its default socket directory.
- [ ] #2 Offline path/command-boundary fixtures for uid 1000/root and custom dirs identify the intended owned daemon, preserve foreign-socket rejection and exercise doctor-fix/shutdown routing without touching live services.
- [ ] #3 Record exact source/fixture evidence and classify already safe, architecture-specific N/A, or demonstrated defect with finite separately reviewable repair scope; do not implement based on source resemblance alone.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Verify the released v0.10.3 outcome in upstream 6eca1ec47d7e49c903abc5d3af2b6148f376d6fe (#3984), then bind the Pi source actually tested. Planning inspected canonical main 976fe8c569a001ad87d6d524364a3345471fc927 and immutable candidate 68d4a501c8986806ddc662f95a7f7f5f8d4a0208; bf719c079941c622acefeab6600d2fc18eea611c has identical relevant files to 68d. Only daemon-ps.ts differs between main and 68d in the five traced source files (probe greeting/request handling), not the default-path or root matcher. Do not substitute Builder/P27 staged changes or assume this is final release qualification. Follow docs/product-contract.md.
2. Trace public-command.ts status/doctor -> runPs, doctor --fix -> runReap(json,false), shutdown -> runShutdownAll(json,explicit force), then daemon-ps.ts discovery/filter/probe/action paths. daemon-socket.ts generates tmpdir()/prime-agent-<getuid()>/daemon.sock; daemon-state-root.ts admits the exact default path, socket directory, agent-dir descendants and registered custom sockets. The Rust never-touch list removed upstream has no equivalent in these inspected TS paths. This supports a source-level already-safe hypothesis, not a completed command-wide fixture claim. Preserve root containment, worker filtering, existing doctor default/live-session protections and shutdown confirmation/force semantics; discovery does not mean doctor --fix must stop a reachable default daemon.
3. Add the smallest offline cases to existing daemon-state-root.test.ts, daemon-socket.test.ts and daemon-ps.test.ts as needed, retaining public-command.test.ts routing coverage. Cover Linux uid 1000/root defaults, a custom TMPDIR, sockets within the selected agent directory and registered external custom sockets. Reject an unregistered outside socket, a socket registered to another agent directory and a shared-prefix sibling directory. Literal default Linux paths are string inputs only: never inspect, connect, unlink or signal those host paths. Exercise actual production discovery and command executors with controlled low-level filesystem/listener/protocol/process boundaries, not mocked discovery results or planner-only assertions. Verify status/doctor identify the intended daemon; doctor-fix safely routes eligible stale/idle custom cases and leaves protected default/live-session cases alone; shutdown routes the intended owned daemon without touching foreign sockets and keeps existing confirmation/force behavior. Do not add a root requirement, live daemon, container, provider call or generic harness. Restore environment/spies and close any disposable resources in finally; use concrete events for asynchronous boundaries, not sleep/poll readiness.
4. After separately authorized implementation, run each modified test directly from packages/coding-agent using npx tsx ../../node_modules/vitest/dist/cli.js --run test/<existing-file>.test.ts. Prove new behavior assertions fail when the relevant production acceptance/routing is temporarily broken, then restore exact production bytes. Run applicable ordering/shuffle checks if concurrency changes, npm run check with full output, and npm run check:test-policy. None ran during planning. Do not weaken policy or copy inherited skips, timers-as-success or mock-only assertions.
5. Record exact code/test revisions, commands and actual outcomes against all three original AC. Classify the verified TS behavior as already safe, genuinely Rust-only internals as architecture-specific N/A, and any demonstrated user-facing failure as a finite separately reviewable repair; missing fixture evidence is not a confirmed defect. No production patch follows merely from source resemblance. Update relevant docs only if behavior or supported usage needs correction; add a package fragment only for a user-visible code change. Keep unknowns and remaining work explicit. This publication authorizes planning only: no test execution, implementation, Episode allocation, AC completion, release or activation. Stop for plan review.

Owner-authorized execution limits (PAPI-198 only): Implementation of this original v0.10.3 verification ticket is explicitly authorized after plan review; the planning-only footer records the prior phase, not withdrawal of that authority. Use only this isolated Episode on the recorded main 976fe8c569a001ad87d6d524364a3345471fc927 basis; preserve the tested-basis distinction from 68d/bf719. Read the current standing docs/product-contract.md in canonical primary without overwriting it or copying its dirty bytes into code history. No main synchronization, merge, release/build/CI/tag, activation, host installation, cleanup, or other-task work.

Use eligible openai-codex/gpt-6.1-sol or gpt-6.1-astra on the same Codex authentication route for every new session/reviewer; no 6.2 or provider fallback. Provision this Episode's own locked project dependencies/tooling, cache, TMP and artifacts through its own environment; never borrow/copy another runtime, venv, node_modules or cache, modify global settings, or alter primary/common-Git/kernel guards. Normal agent Codex transport is unchanged. Validation commands must deny external application traffic and allow needed owned Unix IPC and existing fixture-owned authenticated localhost TCP; loopback policy alone does not prove dynamic-port ownership. No live service, real provider/credential, root requirement or container; literal Linux default socket paths remain controlled strings only.

Whole-task allowance: 2147483648 bytes code/dependencies/history/install/cache/temp/growth, plus 134217728 bytes controls/artifacts/journals/output; preserve normal 128MiB host reserve and all old retained Source envelopes without deletion/packing/sharing credit. Conservative preallocation forecast is 1776MiB: code/assets32, full commonGit160, task history112, own locked dependencies/install640, cache320, temporary/install peak256, code/test/object growth128, generated/typecheck scratch128 MiB; 272MiB code slack. Controls are separately held in full. Stop and report a forecast miss before exceeding allowances. Actual future install, guestFS, continuous RSS and COW peak are unknown until measured.

Trace and test only the original three AC using the existing suites and meaningful production-break controls with exact restoration; a demonstrated product defect requires finite separately reviewable repair scope, not silent spike expansion. Publish tested classification and candidate for owner review. Do not set lifecycle status, prematurely claim the whole task Done/Ready or parity/release qualification. Publish task content only in independent task history through native exact-task operations; preserve other fields, task staging and owners. Normal hooks/nonforce publication; stop on uncertainty. One definitive nonforce rejection permits only informed compatible-range reconciliation; a second rejection or conflict stops.

Execution progress: slice 1 covers Linux default listener discovery, shared-prefix/worker rejection, reachable-default doctor guard and JSON shutdown confirmation refusal. Follow-up slice must complete custom-registry/agent-directory and successful action coverage before any original AC is checked. No scope expansion or production repair is inferred.

Next accepted bounded revision supersedes the prior immediate follow-up order: correct autospy cleanup and overbroad fixture-isolation claims in daemon-ps.test.ts only, with observable broken-cleanup control and required checks. Remaining original coverage waits for a later owner-accepted continuation.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Execution slice 1 (Episode a0c5cbb8; code basis 976fe8c569a001ad87d6d524364a3345471fc927): inspected released upstream fix 6eca1ec47d7e49c903abc5d3af2b6148f376d6fe. Its never-touch default-directory exclusions have no analogue in the inspected TS matcher/probe/executors. Added offline command-executor fixtures in daemon-ps.test.ts for uid 1000/0 and /tmp/custom TMPDIR, using controlled process census, filesystem and protocol boundaries; discovery/root matching/executors are production code. Literal paths are data only. Status lists exactly the default daemon and filters shared-prefix foreign and worker sockets; doctor-fix retains the reachable default; shutdown JSON without force refuses after discovering that default. Initial fixture run failed on ESM namespace spying; explicit Vitest spy modules fixed the fixture. Direct file run then passed 18 tests. Mutation controls and required checks are next, not yet claimed. Custom registered/agent-dir action routing and successful shutdown remain outside this bounded slice; original AC remain unchecked.

Provisioning: own locked npm ci --ignore-scripts --no-audit --no-fund (avoids changing shared Git hooks), own cache/TMP. Install max RSS 436174848 bytes, peak footprint 509384408 bytes; measured dependencies 379160 KiB/cache 138584 KiB; common Git 139960 KiB. Measured retained code/dependency/cache/temp plus full common Git is below allowance; continuous RSS/COW install peak was not measured. Validation uses Episode-owned macOS sandbox profile denying network except owned Unix paths; external TEST-NET connect returned EPERM and owned Unix event-based probe passed. No dynamic localhost TCP is admitted by this slice. No live service, provider, build, release, activation or primary changes.

Slice 1 published code: 48c03e2dadb926e2d2f80e1c804d6c7bdc939275 on JLanders/prime-agent-papi-198-episode-a0c5cbb8 (nonforce push exit 0, ls-remote exact match). Only packages/coding-agent/test/daemon-ps.test.ts changed; production source is unchanged. Classification: default Linux listener discovery and existing default-daemon protection are already safe on the tested 976fe8c569a001ad87d6d524364a3345471fc927 source basis. Rust-only never-touch-list removal is architecture-specific N/A, not a TS production repair. This is partial verification, not whole-task completion or parity qualification.

Reproduction (from packages/coding-agent): sandbox-exec -f /Users/jlanders/worktrees/prime-agent/prime-agent-papi-198-episode-a0c5cbb8/.papi-198-controls/validation.sb npx --no-install tsx ../../node_modules/vitest/dist/cli.js --run test/daemon-ps.test.ts. Final direct run: 18 passed. Final Linux-emulated fixtures also passed shuffled seeds 1981 and 1982 (18 each); earlier bytes passed seed 198. No retries-to-green wrapper. Initial ESM-spy fixture failure and subsequent string-encoding overload type error were fixed in test code. npm run check and npm run check:test-policy passed under the same sandbox; normal pre-commit independently passed full check (939 files, test policy, typecheck, installer, 31 push-guard cases and browser smoke). No new production behavior or protocol change.

Negative controls: temporarily reintroducing Linux uid 0/1000 default-path exclusion made all four new cases fail with empty discovery. Temporarily accepting foreign registry misses made all four fail by listing the shared-prefix sibling socket. Each control exited 1 as intended. Exact production bytes were restored before checks/commit (no production diff). Logs and profile retained at /Users/jlanders/worktrees/prime-agent/prime-agent-papi-198-episode-a0c5cbb8/.papi-198-controls; no literal /tmp default fixture path was accessed. Linux platform/getuid descriptors, TMPDIR dependency spy, agent-dir environment, exit code and boundary spies are restored in finally. This slice tests listener census -> root/worker filtering -> probe -> JSON executor outputs; it does not prove real daemon wire interoperability or socket-directory file sweeps.

Remaining within original task: agent-directory and registered external custom socket handling, another-agent registry rejection, stale/idle eligible doctor-fix actions, live-session protection, successful confirmed/forced shutdown routing and relevant retained public-command routing checks. All three original AC remain unchecked because this single bounded slice does not establish them in full. No lifecycle change; no merge/release/activation/cleanup. Local dependency/cache/control/TMP resources remain retained; full measured worktree plus common Git remains well below 2GiB, and controls below 128MiB. Continuous RSS/COW provisioning peak remains unmeasured; install time report is not a continuous measurement. Own locked Husky shims were materialized in this worktree without modifying shared core.hooksPath, so code commit/push used normal hooks.

Accepted owner disposition for next bounded revision (independent read-only Sol6.1/MAX review of code 48c03e2dadb926e2d2f80e1c804d6c7bdc939275/task fcd1762319cf24e0f5ddea715b31ecf53d97102f): narrow listener/default-retention/JSON-refusal evidence is credible, not whole-task acceptance. Correct ONLY fixture isolation and claims in existing daemon-ps.test.ts next. In Vitest 4.1.10, vi.mock(...,{spy:true}) autospies have no restore callback; spyOn(existing mock) returns that mock, and restoreAllMocks invokes only MOCK_RESTORE. Current finally therefore leaves tmpdir, fs.existsSync/readdirSync/unlinkSync and spawnSyncHidden implementations installed. Explicitly reset these autospies in finally or apply an equivalent minimal correction. Prove observable cleanup with a meaningful fail-on-broken-cleanup control, not an assertion of a mock answer; restore exact source after controls. The earlier note claiming all boundary spies restored is incorrect and is superseded by this finding.

Narrow the comment claiming filesystem boundaries cannot reach the host: foreign matching currently calls realpathSync.native on the fixture agent path. No literal Linux default socket access or mutation was demonstrated. Prefer an accurate comment or narrowly control that boundary; no guard framework. Existing validation.sb constrains networking only, NOT filesystem writes. Preserve own environment/resource allowances, network restrictions, no live default paths and primary/commonGit/kernel guards. Run the modified file directly and applicable shuffles, full npm run check and check:test-policy; publish one coherent test-only revision and native task evidence, then report/stop. No production patch, other task, scope expansion, lifecycle change, parity/release, or automatic extra slice. Original custom registry/agent-dir/action/live-session/successful-shutdown/public-command obligations remain open for a later accepted continuation; do not combine them with this correction.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Slice 1 only: published test-only code 48c03e2dadb926e2d2f80e1c804d6c7bdc939275. Linux uid 1000/root default listener discovery verified with controlled offline boundaries; reachable-default doctor protection and JSON shutdown confirmation refusal preserved. Direct and shuffled tests plus required checks pass; two production-break controls fail as intended and exact production bytes are restored. Production classification: already safe for tested paths; no repair made. Original AC/custom-action/successful-shutdown verification remain unfinished. Task remains In Progress for owner review.
<!-- SECTION:FINAL_SUMMARY:END -->
