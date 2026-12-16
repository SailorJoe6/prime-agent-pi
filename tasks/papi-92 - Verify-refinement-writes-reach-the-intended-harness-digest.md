---
id: PAPI-92
title: Verify refinement writes reach the intended harness digest
status: In Planning
assignee: []
created_date: '2026-12-07T17:10:00Z'
updated_date: '2026-12-16T00:32:00Z'
labels: []
milestone: m-5
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.5
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/033eea1705c5ae953fe7cd7a5e7e7c45317e0dfe/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/7995c17f0d6277d7f31f5f9cff6315beb06d07fc
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/refinement/refinement.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/agent-session.ts
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 92000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable .5 #4082. Pi refinement.ts already defines global agent-dir/harness and local session-artifact-dir/harness helpers, unlike the repaired Rust orphan paths. Determine exact daemon/print/RPC route binding before asserting any analogous storage bug.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Harmless fixture entries written through supported daemon, print/JSON and RPC refinement paths appear in the intended subsequent local/global digest.
- [ ] #2 Custom session-dir and two-session fixtures establish local isolation and intended shared global state.
- [ ] #3 Record exact write/read path evidence and propose only demonstrated route repairs; preserve legacy files and do not migrate or modify real user harness state.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Planning only. Follow docs/product-contract.md and the existing three acceptance criteria. No implementation or parity claim follows from this plan.

Observed baseline: Pi 976fe8c569a001ad87d6d524364a3345471fc927 already has global agent-dir/harness and local session-artifact-dir/harness helpers. main.ts passes sessionDir and serializedRefine through the runtime config; daemon-mode.ts opens/creates SessionManager with config.sessionDir and routes refine to AgentSession.refine. AgentSession selects the local artifact path, saves refinement results with harnessStatePath, and reloads merged local/global state for digest delivery. Kernel environment supplies RLM_HARNESS_STATE_DIR and RLM_GLOBAL_HARNESS_STATE_DIR to Python harness writes. These source observations do not establish end-to-end correctness.

1. Map the actual supported daemon, text-print, JSON-print and stdin/stdout RPC entry paths to the writer, selected SessionManager/session artifact directory, global store and subsequent model-visible harness digest. Cover daemon-backed paths selected by production main; include a distinct supported in-process branch only when inspection shows it is reachable and materially changes binding. Identify the exact public refinement trigger/completion event and next digest boundary for each route. Do not invent a print-only command or require a new API. Record precise code revision/path anchors and distinguish source facts from executed evidence.
2. Characterize those paths offline using the smallest existing module-owned process/suite fixtures and faux provider. The existing daemon-serialized-refine process test proves an empty proposal/order, not a saved entry or later digest. Supply a deterministic non-empty harmless local/global marker proposal through the real refinement application path, wait for its concrete completion, then capture the marker in the actual subsequent provider input/digest or supported session-message view. Assert the stored result harnessStatePath, the corresponding on-disk entry, and the intended local/global scope together; a helper-only path assertion, event acknowledgement, stub return or successful write without the later digest is insufficient. Exercise Python harness CRUD-to-host-digest binding as the existing kernel writer counterpart where that supported route is involved, without substituting it for the refinement application route.
3. Use disposable agent and session roots, including a custom session directory outside the agent root. With sessions A/B sharing one disposable global root, prove distinct local stores: A-local is in A's later digest, absent from B; B-local remains isolated; one explicit global marker appears in both at their next supported digest boundary. Resume the same persisted fixture session where print exits before a later turn; do not treat a newly created session as the original local identity. Keep fixtures small enough that digest ranking cannot hide the intended markers. Record resolved write/read paths and observed session IDs; preserve normal local-over-global overlay behavior without adding new precedence requirements.
4. If a fixture demonstrates a binding/delivery failure, first retain the failing observable case, then propose only its smallest route repair. If routes already agree, report that evidence and make no speculative production change. Preserve legacy files, recorded harnessStatePath and existing rollback semantics; use disposable legacy fixtures only where a repair touches those paths. Do not migrate real user state, duplicate stores, copy Rust wrong-store refusal, change public v0.9.8 APIs or add a general storage framework. Helpers alone do not justify a repair or parity claim.
5. In separately authorized implementation, extend the existing owning suites rather than creating one file per issue. Use event/deferred readiness, isolated paths and port 0 if sockets are needed; restore environment/cwd and close all owned processes, kernels and sockets in finally. Do not copy existing polling cleanup as a required technique. Use no live provider, credentials or paid tokens. Run every modified test directly from its package root; prove it fails when the production binding/digest behavior is broken, restore production, and run ordering/process cases with distinct shuffle seeds, stopping on the first failure. Run npm run check and npm run check:test-policy with full output after code changes; no npm test/build/dev. Update relevant harness/session docs and package fragment only for actual behavior changes. Publish exact per-route outcomes, path evidence and coverage limits in this task; keep all three criteria unchecked until supported by executed evidence.

Current gaps: no non-empty cross-mode write-to-later-digest proof, no executed custom-directory/two-session matrix, and no demonstrated route repair. No fixtures, tests, application processes, kernels, dependencies or new actors ran during planning. The above fixture techniques/file choices remain revisable means, not additional acceptance criteria. Root/operator review and separate implementation authority are the next decision; dependency isReady is not semantic readiness.
<!-- SECTION:PLAN:END -->
