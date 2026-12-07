---
id: PAPI-45
title: Make bundled search availability follow selected credentials
status: In Progress
assignee: []
created_date: '2026-11-22T22:19:00Z'
updated_date: '2026-12-07T04:57:00Z'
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
type: feature
ordinal: 45000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
v0.10.2 follow credential availability; new-session skill gate/settings. This is not a new Serper service or permission to change credential source precedence. Can be observed on Serper independently of Eco.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 With automatic availability, a fresh session omits the bundled skill without its selected fixture key and includes it with one.
- [ ] #2 Explicit enable/disable wins in both cases.
- [ ] #3 A user’s same-name skill retains precedence.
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
<!-- SECTION:NOTES:END -->
