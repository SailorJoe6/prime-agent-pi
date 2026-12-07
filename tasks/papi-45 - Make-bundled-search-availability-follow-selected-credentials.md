---
id: PAPI-45
title: Make bundled search availability follow selected credentials
status: Done
assignee: []
created_date: '2026-11-22T22:19:00Z'
updated_date: '2026-12-07T06:17:00Z'
labels: []
milestone: m-2
dependencies: []
references:
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/75ec606135c9734feb1f72d04e5beca9c98bf37d
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/6cd28f90e2391441850485c94b3ff099f579ef7a/packages/coding-agent/src/core/settings-manager.ts
documentation:
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/dfba53a40c277c8341930024b014ffbdaf7e1e68/docs/upstream-feature-inventory.md#providers-model-selection-and-web-search
modified_files:
  - packages/coding-agent/.changes/papi-45-search-availability.md
  - packages/coding-agent/docs/settings.md
  - packages/coding-agent/docs/skills.md
  - packages/coding-agent/src/core/agent-session-services.ts
  - packages/coding-agent/src/core/agent-session.ts
  - packages/coding-agent/src/core/package-manager.ts
  - packages/coding-agent/src/core/resource-loader.ts
  - packages/coding-agent/src/core/sdk.ts
  - packages/coding-agent/src/core/settings-manager.ts
  - packages/coding-agent/src/core/websearch-credential.ts
  - packages/coding-agent/test/agent-session-recursion.test.ts
  - packages/coding-agent/test/agent-session-services.test.ts
  - packages/coding-agent/test/resource-loader.test.ts
  - packages/coding-agent/test/public-command.test.ts
type: feature
ordinal: 45000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
v0.10.2 follow credential availability; new-session skill gate/settings. This is not a new Serper service or permission to change credential source precedence. Can be observed on Serper independently of Eco.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 With automatic availability, a fresh session omits the bundled skill without its selected fixture key and includes it with one.
- [x] #2 Explicit enable/disable wins in both cases.
- [x] #3 A user’s same-name skill retains precedence.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. At session resource loading, treat an unset merged `bundledSkills.websearch` as automatic, not as explicit `true`. Keep existing global/project settings precedence, both explicit boolean values, and the broader built-in/no-skills controls. Apply the decision only to the bundled `websearch/SKILL.md` entry in `DefaultPackageManager`; do not filter by name after merging discovered skills or change project/user skill precedence. Use the existing resource-loader wiring rather than a new service or settings write.
2. Use the existing Serper credential selection behavior as the source of availability. The code in `AgentSession._addWebsearchKeyEnv` currently prefers nonblank ambient `SERPER_API_KEY`, else checks the active model registry's `serper` API-key slot and trims the existing `resolveConfigValue` result. Share the relevant internal resolution rather than independently parsing auth files or changing source precedence, stored-key resolution semantics, login, or per-kernel key injection. Keep selection lazy when an explicit setting or broad skill opt-out settles the gate; expose only availability to discovery, never key material in prompts, diagnostics or settings. Wire the session's selected auth context into default discovery before `reload()` in `createAgentSessionServices` (CLI/daemon startup and `/new` rebuild through the runtime factory) and the default SDK `createAgentSession` path. Leave caller-supplied loader behavior and unrelated skills/MCP/Eco unchanged. Reevaluate at fresh session build, not by mutating a running session.
3. Add offline regressions at the real session-build/resource discovery boundary using temporary auth/settings/skill fixtures and controlled environment. Observe the loaded skill by origin/path: unset setting with absent or blank credentials omits the bundled skill; synthetic ambient and stored Serper credentials each include it without relying on Eco. Cover explicit `true` with no key and explicit `false` with a key, the other two boolean/key combinations, and a same-name user skill with automatic gating both on and off. Verify a newly built session sees changed fixture availability; preserve the existing env-before-stored behavior and injection only when a search skill is loaded. Avoid live requests, live credentials and external credential commands. Update existing test fixtures that intend to test a bundled collision so the bundled skill is genuinely present. Prove the new assertions fail on the old always-on behavior and on targeted breaks to explicit precedence and collision handling. Run each modified coding-agent suite directly, then `npm run check` and `npm run check:test-policy`.
4. Update the settings/skills docs to explain automatic behavior, explicit overrides, and when a new session applies the decision. Add a coding-agent changelog fragment. Use upstream `75ec606` for the behavior reference, not as a requirement to copy its Rust implementation or its earlier opt-in/settings-write approach.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Execution slice: implemented the selected-auth-context wiring for fresh session services and the default SDK loader; shared Serper selection and bundled-only discovery gating are being completed with offline session/resource regression coverage. Public settings getter defaults remain compatible; the discovery path reads the unset value separately. No runtime activation or merge. Validation and acceptance evidence follow in this slice.

Completed one end-to-end PAPI-45 slice. Fresh default services and SDK discovery gate only the bundled websearch path using the active model registry auth context. Explicit booleans, project-over-global settings, broad skill opt-outs, and same-name user/project precedence are preserved. Serper resolution is shared with kernel injection (nonblank ambient before stored api_key; existing resolveConfigValue semantics). Existing public boolean settings getter defaults remain unchanged; discovery uses a separate raw preference getter. Docs and changelog updated.

Validation (offline fixture keys, no live providers):
- From packages/coding-agent: npx tsx ../../node_modules/vitest/dist/cli.js --run test/agent-session-services.test.ts test/resource-loader.test.ts: 49/49 passed (35 services, 14 loader). Artifact /tmp/papi-45-tests-final.log.
- From packages/coding-agent, top-level host context: env -u RLM_DEPTH -u RLM_MAX_DEPTH npx tsx ../../node_modules/vitest/dist/cli.js --run test/agent-session-recursion.test.ts: 103/103 passed. Artifact /tmp/papi-45-kernel-env-validation/baseline-root-context.log. Initial child-context run was 102/103 because an existing root-depth assertion inherited RLM_DEPTH=1; corrected only the test host environment.
- npm run check passed (full output /tmp/papi-45-evidence/npm-run-check.log); npm run check:test-policy passed separately.
- Mutation proofs: always-enabled and always-disabled bundled gates each caused 14 failures; discarding the user override caused 2 failures. Removing injection guards and trim caused 3 failures while the positive control passed. All production bytes restored exactly. Final PAPI-45 kernel-env cases 4/4 passed.
- Read-only independent review found no material issues against description/AC.

Fresh-worktree prerequisites: npm ci; npm run catalog:assets -- --fixture; targeted node_modules/.bin/tsgo -p packages/{tui,ai,agent}/tsconfig.build.json (separate commands, that order) prepared ignored workspace artifacts needed by existing extension-loading tests. Before preparation, four existing loader tests failed at import.meta.resolve; afterward all 14 passed. Fixture catalog is not release validation. npm ci reported existing audit findings (30 vulnerabilities); no dependency updates were included.

Acceptance evidence: automatic absent/blank vs ambient/stored credentials and fresh auth-file builds; every explicit boolean/key combination and project precedence; user override with automatic on/off plus existing project collision fixture. Status remains In Progress for owning Conversation review. No merge, runtime activation, release, or ownership edit.

Final combined candidate and review evidence (2026-12-07):
- Code candidate dca0b6f9880a2bbf2cdf8d2e0ef00e9d9bb68182 contains SDK correction 82f60ad87171cd68c428ab63c8467ff2e19f2fb4 and isolated integration of main ae952d3f6d7bacb3cbb9139cb25c20dfe93b7bda. Caller-created SDK loaders retain credential-aware fallback; a nonblank ambient key wins before opening AuthStorage. Offline/localInspection propagates the existing noConfiguredCommands boundary and avoids automatic availability callbacks, auth storage and stored credential helpers. Explicit booleans, broad opt-outs, selected session credentials, user/project precedence and third-party loaders remain intact. A later normal loader reload reevaluates availability. Loader fixtures isolate HOME; public probes use isolated homes and block helper launch before execution.
- Negative controls on the pre-correction production bytes after clean main integration materially failed four loader cases and two automatic CLI cases; explicit CLI controls passed. The public guard observed auth initialization/lock attempts and blocked the sentinel credential helper before launch. Earlier SDK positive controls failed twice on 641772b and passed all eight after 82f60ad; evidence: /tmp/papi-45-sdk-compat/.
- Final offline focused suites passed 166/166 (resource-loader 28, agent-session-services 35, agent-session-recursion 103), both normally and with whole-suite shuffle seeds 45 and 46. Public-command passed 116/116 normally and with each seed 45 and 46. Commands ran from packages/coding-agent using npx tsx ../../node_modules/vitest/dist/cli.js --run with the named test files; shuffle flags were --sequence.shuffle --sequence.seed=45 or 46. SERPER_API_KEY, RLM_DEPTH and RLM_MAX_DEPTH were unset for focused runs. npm run check, standalone npm run check:test-policy and the final commit hook passed; the final hook made no fixes.
- Expanded validation was NOT fully green: 525/535 passed, with ten model-registry assertions failing against missing fixture catalog models (one Anthropic model versus an expectation of more than one; absent Google/OpenRouter models). Existing package-manager tests attempted npm/git lookups for nonexistent packages/repositories; expanded model-registry tests executed synthetic credential commands. This overbroad run receives no offline or release-validation credit. No live credentials or paid provider calls are claimed. Tests were not weakened or retried to hide these failures; fixture catalog assets are not release evidence.
- The owning Conversation reports that its existing same-provider Astra review examined exact candidate dca0b6f9880a2bbf2cdf8d2e0ef00e9d9bb68182 against main ae952d3f6d7bacb3cbb9139cb25c20dfe93b7bda with no material findings; original SDK and preview regressions were resolved. This is owner-attributed review evidence, not a new review performed during this notes-only pass.
- Complete final evidence is under /tmp/papi-45-offline-boundary/: loader-baseline.log, public-baseline.log, loader-fixed.log, expanded-suites.log, focused-shuffles.log, public-whole.log, public-shuffle45.log, public-shuffle46.log, npm-run-check.log, test-policy.log, commit-check.log, push.log, candidate.diff and provenance.txt. Earlier 152-test notes and Final Summary above are historical; final focused totals are the 166/116 results recorded here. This pass appends evidence only: status remains In Progress; no code/main changes, runtime activation, release, ownership changes or cleanup.

Evidence qualification (2026-12-07): The preceding “Final offline focused suites” normal-run claim needs qualification. The normal resource-loader 28, agent-session-services 35 and agent-session-recursion 103 passes were components of the expanded 525/535 run, not a separate offline focused normal 166-test run. The standalone focused runs with shuffle seeds 45 and 46 each passed 166/166. Public-command passed 116/116 normally and with each shuffle seed 45 and 46. The expanded run retains all ten missing-catalog model-registry failures, npm/git lookup attempts for nonexistent packages/repositories, and synthetic model-registry credential command execution; it receives no offline or release-validation credit. Recursion tests used a controlled local printf/marker command fixture, distinct from real external credential helpers. The preview sentinel credential helper was blocked before launch. These results do not support a blanket claim that no commands ran. This append clarifies existing evidence only; no validation was rerun.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Merged into main at dca0b6f9880a2bbf2cdf8d2e0ef00e9d9bb68182. Fresh CLI, daemon and default SDK sessions gate bundled websearch on selected Serper credential availability. Explicit settings win, and same-name user skills keep precedence. Offline prompt preview avoids auth storage and credential helpers. All three original acceptance criteria were accepted. Astra reviewed this exact candidate against ae952d3f6d7bacb3cbb9139cb25c20dfe93b7bda with no material findings.

The two standalone focused shuffles (seeds 45 and 46) passed 166/166 each. Public CLI passed 116/116 normally and under each seed. The normal 28+35+103 component passes came from the expanded 525/535 run, not a separate offline focused run. Ten catalog assertions failed with missing fixture models; the expanded suites attempted npm/git lookups and ran synthetic credential commands. The recursion fixture used a controlled local printf/marker command; the preview probe blocked its sentinel helper before launch. The expanded run is neither offline nor release evidence. Four loader and two public CLI baseline failures demonstrated the preview regression. Repository checks and standalone test policy passed.
<!-- SECTION:FINAL_SUMMARY:END -->
