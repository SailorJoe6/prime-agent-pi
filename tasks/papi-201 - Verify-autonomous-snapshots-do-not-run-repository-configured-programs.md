---
id: PAPI-201
title: Verify autonomous snapshots do not run repository-configured programs
status: In Progress
assignee: []
created_date: '2026-12-07T17:27:00Z'
updated_date: '2026-12-16T02:13:00Z'
labels: []
milestone: m-3
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.3
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/efb25e2be62507f8a13a157545d031da213abac9/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/a3e261c27232591fee999b87d0d61e1954f1a2a5
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/autonomous.ts
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 201000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable v0.10.3. Outcome: Autonomous-gate workspace inspection does not launch repo-configured fsmonitor/hooks/external diff/textconv or lazy-fetch helpers while still detecting submodule changes. Pi analogue at e5c4410a5555fec75e1410d86511af48abe0cbdc: packages/coding-agent/src/core/autonomous.ts. Evidence limit: Current snapshot command construction was not compared; Rust git invocation hardening is not proof of a Pi vulnerability. Read-only intake; no reproduction/test execution or confirmed Pi defect is claimed. Preserve documented extensibility, Python callers, state, selected provider/account and existing live task ownership.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Autonomous-gate workspace inspection does not launch repo-configured fsmonitor/hooks/external diff/textconv or lazy-fetch helpers while still detecting submodule changes.
- [ ] #2 Benign disposable program markers cover named helper paths and submodules; record supported filter limitations without executing attacker payloads or silently expanding trust/product policy.
- [ ] #3 Record exact source/fixture evidence and classify already safe, architecture-specific N/A, or demonstrated defect with finite separately reviewable repair scope; do not implement based on source resemblance alone.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Bind released evidence: v0.10.3 at efb25e2be62507f8a13a157545d031da213abac9 contains a3e261c27232591fee999b87d0d61e1954f1a2a5. Its final snapshot contract blocks fsmonitor, index-write hooks, external diff/textconv and promisor transports, preserves dirty submodule/gitlink visibility, and documents clean/process-filter residuals. At primary main 976fe8c569a001ad87d6d524364a3345471fc927 and comparison candidate 68d4a501c8986806ddc662f95a7f7f5f8d4a0208, autonomous.ts has the identical blob 012a297a36d63108fbf0255985d591915417b325. Actual AgentSession public gate/continuation paths reach captureGitWorktreeSnapshot and spawnHidden inherits the child environment; there is no intervening safety layer. --no-ext-diff already protects the top-level external diff path. Other named protections and forced submodule visibility are absent in the exact snapshot invocation. This is a confirmed command-boundary hardening gap, not a claim that every helper runs or an exploit was reproduced.
2. In one native isolated Episode based only on main 976fe8c, first add safe regression evidence through the existing autonomous module/process boundary. Use hermetic disposable repositories and inert markers/denied-invocation expectations; unsafe baseline invocations must be rejected before launching a configured program. Exercise the real public gate entry, index unchanged behavior and dirty submodule/gitlink retry visibility under repository ignore/diff settings. Record which named paths are guarded, already safe, unsupported/N/A or residual; publish the finite repair evidence before a production change. Do not execute attacker payloads, use live/untrusted repositories, network targets, credentials or live model providers.
3. Repair only the confirmed private snapshot Git boundary with command-scoped controls equivalent to the released outcome: disable fsmonitor and index-refresh writes on both probes, disable external diff/textconv, force short submodule diff plus visibility, deny all transport protocols and lazy fetch only for these probes. Preserve gate command behavior, existing snapshot exclusions/hash/failure handling, cancellation/time/output limits and all public v0.9.8/Python/Orca/Claw/state/rollback behavior. Keep normal user Git commands unchanged. Document the released clean/process-filter limitation instead of inventing a sandbox or trust policy. Techniques are revisable; any real unavoidable compatibility choice returns to Root/Joe.
4. Run each modified test directly from packages/coding-agent with the native tsx/Vitest runner; use the existing faux harness for suite work. Prove meaningful production RED -> exact restore -> GREEN without launching unsafe helpers; repeat process/order cases with distinct shuffle seeds, stopping on failure. Run full-output npm run check plus standalone npm run check:test-policy. Keep failures/limits. Add the package changelog fragment and concise scope/evidence documentation. Use only owned project dependencies/fixtures under the 2 GiB checkout/tools/deps + 128 MiB controls + 128 MiB host-free reserve; forecast the complete environment before Episode/resource/environment setup.
5. Publish the exact task-only and Episode code evidence coherently, obtain independent openai-codex GPT-6.1 Sol/MAX review of the actual candidate, and report acceptance against the existing 3 AC. Hold Done until actual AC evidence and review are accepted. No main merge, activation, install, release, tag or cleanup. Root/Builder integrates the isolated patch into 68d or a successor and owns release qualification. Managed implementation may use the supported openai-codex/gpt-6.1-sol MEDIUM default accepted by Root; report the actual launch model/effort without changing globals or forcing a custom launcher.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Accepted Episode bounds: implementation is authorized for PAPI-201 only from primary main 976fe8c569a001ad87d6d524364a3345471fc927, not Builder 68d or a newer remote main. First assess benign offline disposable fixtures with inert markers/denied-invocation assertions; reject unsafe launches before any configured program runs. Publish exact source/fixture classification and finite necessary repair scope before a production patch. Already-safe/N/A needs evidence, not an unnecessary patch. Limit repair to named private snapshot protections, submodule-change visibility and documented clean/process-filter residuals; preserve ordinary user Git, public v0.9.8 APIs, Python-first behavior, Orca/Claw, state, provider/account and rollback.

Complete high-water physical forecast: 1824 MiB within the 2048 MiB task cap: checkout/source COW 64; code/task Git history, metadata and object growth 288; owned locked npm workspace dependencies 640; private npm cache 192; install/extraction TMP peak 256; fixtures/test/transpile/log TMP 128; contingency 256. Separate controls 128 MiB plus untouched host-free reserve 128 MiB. Count all attributable tools/runtime/history/objects/COW/cache/logs/TMP honestly, including installation peaks; no borrowing, shared dependencies, deletion/reset credits or hidden allocations. Use owned npm ci, private cache/config and a short owned /tmp/p201-* TMPDIR. No unnecessary test-Python environment, kernel bootstrap/prewarm or catalog generation. Stop and report before exceeding the cap.

Keep openai-codex/gpt-6.1-sol; the managed MEDIUM default is accepted and actual model/effort must be reported. No 6.2, provider fallback, shared global changes or custom launcher/model churn. Use direct modified-file Vitest runs and the faux suite harness, meaningful RED/exact restore/GREEN, deterministic process/order coverage with multiple shuffle seeds stopping on first failure, full npm run check and separate npm run check:test-policy. No attacker payload/reproduction, live/untrusted repositories, network targets, credentials or live/paid providers. Request Root's short exact-task content-publication slot through the owning Conversation before later task writes; preserve foreign bytes/staging. Keep all three original AC and hold Done until actual evidence plus independent eligible same-provider 6.1 review of the exact candidate are accepted. No main merge, install, activation, release, tag, cleanup or interference with Builder/Source P35.

Assessment checkpoint before production change (2026-12-16): code HEAD remains 976fe8c569a001ad87d6d524364a3345471fc927; production autonomous.ts remains blob 012a297a36d63108fbf0255985d591915417b325. Draft regressions are confined to packages/coding-agent/test/suite/agent-session-autonomous.test.ts. Git is 2.54.0 (Apple Git-157). Reproduction command from packages/coding-agent: npx tsx ../../node_modules/vitest/dist/cli.js --run test/suite/agent-session-autonomous.test.ts -t PAPI-201. Complete output: /tmp/p201-kkjamftm/red.log (four expected failures, 38 unselected existing cases). The public refreshAutonomousGates boundary test refuses status before spawn at the missing fsmonitor control. Three separate real benign disposable Git fixtures demonstrate suppressed retries after ignored tracked-file, untracked-file, and advanced submodule gitlink changes. These are defensive boundary/behavior findings, not helper execution or exploit reproduction.

Classification: --no-ext-diff is already present and protects the top-level external diff path; --no-optional-locks is already present. Fsmonitor, textconv and probe-only transport/lazy-fetch denial are absent from the source command boundary; those helper paths have not been executed or reproduced. Index auto-refresh must be suppressed on diff while preserving the existing no-optional-locks control; index-byte invariance is an assertion awaiting GREEN, not established baseline success. Dirty/advanced submodule visibility is a demonstrated defect under repository ignore settings. Clean/process filters are residual Git behavior, not covered by a blanket no-program-execution or sandbox guarantee; no filter/trust redesign is authorized. No Rust-specific N/A is claimed for these TypeScript Git probes.

Finite repair scope: only private snapshot command-scoped fsmonitor=false and diff.autoRefreshIndex=false, existing no-optional-locks, no-ext-diff/no-textconv, forced visible short submodules, and probe-only deny-all transport plus no-lazy-fetch environment. Preserve ordinary gate/user Git commands, exclusions, hashing, failure/cancellation/output/time handling and public APIs/state/integrations. The draft core.hooksPath=/dev/null assertion and exact six-probe order are revisable test choices, not requirements; remove them in favor of supported behavior. Ensure fixture environment restoration also covers setup failures. No production patch exists yet. Remaining work: corrected boundary/fixture coverage, bounded defensive repair, meaningful RED/exact restore/GREEN, full modified-file runs and seeded focused repeats, checks, docs/changelog, exact candidate independent eligible 6.1 review and evidence against all three unchanged AC.

Publication authority correction: the owner removed the agent-created global writer/ACK bottleneck for this same nonblocked Episode's content-only writes in its verified independent clone. This supersedes the earlier content-slot instruction above. Primary Conversation/status/create writes remain serialized; status remains In Progress and the Episode does not own lifecycle changes. Use native exact-task writes, selected-only commits with normal hooks, non-force publication and direct full-byte/native-field proofs. One informed reconciliation is allowed only for a definitive rejection of this Episode's own unpublished selected-task commit after full fresh remote review; uncertainty, foreign pending work, semantic conflict or second rejection stops for owner inspection.

Owned setup: npm ci --no-audit --no-fund succeeded with 429 packages using private /tmp/p201-kkjamftm cache/config/TMP; no borrowed dependencies, catalog assets or test Python environment. Observed checkout including dependencies/task clone 493 MiB, node_modules 389 MiB, private cache/TMP 140 MiB, shared code Git directory 141 MiB conservatively counted; approved high-water forecast remains 1824 MiB within 2048 MiB, plus separate 128 MiB controls and 128 MiB host-free reserve. Native session model records confirm openai-codex/gpt-6.1-sol, medium. No merge/install/activation/release/tag/cleanup. All AC remain unchecked pending actual evidence and owner acceptance.
<!-- SECTION:NOTES:END -->
