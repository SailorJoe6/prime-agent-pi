---
id: PAPI-41
title: Explain fresh scoped default resolution
status: In Progress
assignee: []
created_date: '2026-11-22T22:19:00Z'
updated_date: '2026-12-06T05:37:00Z'
labels: []
milestone: m-1
dependencies: []
references:
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/61b89bb9809b053a236c978ba92ec5b409ce41bd
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/6cd28f90e2391441850485c94b3ff099f579ef7a/packages/coding-agent/src/core/model-resolver.ts
documentation:
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/dfba53a40c277c8341930024b014ffbdaf7e1e68/docs/upstream-feature-inventory.md#providers-model-selection-and-web-search
  - packages/coding-agent/docs/sdk.md
  - packages/coding-agent/docs/session-format.md
modified_files:
  - packages/coding-agent/src/main.ts
  - packages/coding-agent/src/core/agent-session-services.ts
  - packages/coding-agent/src/core/model-registry.ts
  - packages/coding-agent/test/daemon-mode.test.ts
  - packages/coding-agent/docs/session-format.md
type: feature
ordinal: 41000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
v0.10.1 waited for private defaults; fresh session create and opening status/history. Preserve explicit model and restore precedence. Print’s restored defaults are a separate TASK-1 comparison, not a second new selector.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A delayed fixture grant for the configured in-scope private model lets the intended selection win.
- [ ] #2 A definitively unavailable default produces a recorded fallback reason and respects the requested scope.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Trace fresh session creation from CLI/daemon and the runtime SDK into model selection. Keep the original `--models` / `enabledModels` patterns until readiness is resolved; an empty early match is not an unrestricted scope. Preserve explicit model precedence and the existing saved-model restore path. Compare Print restored defaults only under TASK-1; do not add a second selector for it.
2. At the fresh selection boundary, use the existing bounded catalog/auth readiness mechanism when the configured private default could match the requested scope but is not yet available. Re-resolve eligibility after readiness using the active auth/team and ordinary scope matching. An authorized in-scope default wins before startup is finalized. If it cannot be selected, use the normal eligible in-scope alternative or the existing no-model outcome if there is none. Do not synthesize or select an ungranted private model, widen the scope, or silently switch auth routes.
3. Carry the actual selection and, when the configured default cannot be used, the reason through opening status and session history. Reuse existing fallback presentation and an appropriate durable session entry; keep the explanation out of model context and machine stdout. Report availability observed at startup or when waiting stops; a catalog deadline does not establish pending private auth. Do not record a fallback when a delayed grant succeeds.
4. Test the supported fresh-create path with a disposable auth/catalog fixture: hold the private grant behind a deferred event, prove startup does not commit the fallback, then release it and check the opening selection and history. In the definitive-denial case include both an eligible in-scope fallback and an attractive out-of-scope decoy; assert the real selected model, opening reason and saved history readback. Cover empty eligible scope, explicit override and saved restore precedence. Show that disabling the wait or dropping the recorded reason breaks the corresponding public-path assertion. Run the affected package tests with multiple shuffle seeds, `npm run check`, and `npm run check:test-policy`; add a coding-agent changelog fragment for the user-visible behavior. No live provider required.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
First execution slice: prove fresh scoped selection through createAgentSession with configured enabledModels and a controlled private grant. SDK currently ignores configured scope at initial selection; CLI/daemon builds a separate early scope snapshot. Opening reason persistence and CLI/daemon wiring remain separate follow-up work.

SDK slice at 2c9dac16d1ddf3cac4f8862c7b659ab828863747: fresh SDK create without an explicit model or resolved scope honors enabledModels, waits on an in-scope private default, and chooses only an authenticated scoped model or no model. Deferred grant test confirms no model is committed while waiting and reads the actual selection back from JSONL. Denial tests cover an out-of-scope decoy and no eligible alternative; opening SDK result explains the fallback. Both affected suites pass 31 tests per seed (41 and 3628); removing the wait fails the deferred-grant test; npm run check and npm run check:test-policy pass. Remaining: CLI/daemon wiring, durable fallback reason and deadline distinction, and public-path precedence controls. Both aggregate criteria remain open.

Interactive startup slice at d3abfb138b5eb443d1bb730c3eeac4a08b723157: runtime creation passes original --models/enabledModels patterns into shared fresh scoped selection. Daemon summary supplies the opening reason, and startup-model-fallback custom entries persist that reason outside model context. In-process daemon create tests with stubbed registry readiness prove delayed-grant selection/no fallback record, denial with scoped fallback, deadline wording, empty scope (no persisted model), and explicit/saved precedence. Five suites passed 233 tests per seed (41 and 3628); dropping the saved reason failed all three fallback cases while the grant control passed. npm run check and npm run check:test-policy passed. No actual provider refresh, CLI subprocess/socket, or TUI end-to-end proof in this checkpoint. Reviewed existing refresh fingerprint guard and added wait intent for ambiguous exact bare IDs without changing final scope resolution; same-auth/team behavior was not independently proven here. Both aggregate criteria remain open for review.

Accepted bounded review revision of d3abfb138: keep original fresh headless and interactive --api-key --models scope until shared readiness, including an empty early match; preserve explicit and saved precedence and existing provider/key binding. Replace preliminary interactive output with the daemon opening outcome. Report observed availability only, not inferred pending private auth. Validate fixture-backed CLI output and persisted reason without a live provider; no change to Print restore.
<!-- SECTION:NOTES:END -->
